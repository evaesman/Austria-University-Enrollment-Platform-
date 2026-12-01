import type { CaseStage, Prisma, Track } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { assertCan, can, type Actor } from "@/lib/permissions";
import { tr } from "@/lib/utils";
import { PART2_TRIGGER_STAGE, stageIndex } from "@/lib/stages";
import { getPaymentProvider } from "@/providers/payments";
import { getConfigNumber } from "@/server/config/values";
import { notify } from "@/server/notifications/notify";
import { trackEvent } from "@/server/analytics/track";
import { generateInvoicePdf } from "./invoice-pdf";

export { PART2_TRIGGER_STAGE }; // Part 2 becomes due when the case reaches this stage (spec section 10)
export const PART2_DUE_DAYS = 14;
const DAY = 86_400_000;
const appUrl = () => process.env.APP_URL || "http://localhost:3000";

/** Third-party costs: shown for information only, never charged or marked up. Amounts come from config. */
export async function thirdPartyCosts(track: Track) {
  if (track === "A") {
    return [
      { key: "tuition", amountEur: await getConfigNumber("tuition.nonEu.semester", 726.72), per: "semester", url: "https://studieren.univie.ac.at/en/tuition-fee/" },
      { key: "oeh", amountEur: await getConfigNumber("oeh.fee.semester", 25.2), per: "semester", url: "https://www.oeh.ac.at" },
      { key: "permitFee", amountEur: await getConfigNumber("permit.fee", 218), per: "once", url: "https://www.migration.gv.at" },
      { key: "insurance", amountEur: await getConfigNumber("insurance.oegk.monthly", 78.84), per: "month", url: "https://www.gesundheitskasse.at" },
      { key: "apostille", amountEur: null, per: "document", url: "https://www.bmeia.gv.at" },
      { key: "translation", amountEur: null, per: "page", url: "https://www.gerichts-sv.at" },
    ];
  }
  return [
    { key: "oeh", amountEur: await getConfigNumber("oeh.fee.semester", 25.2), per: "semester", url: "https://www.oeh.ac.at" },
    { key: "insurance", amountEur: await getConfigNumber("insurance.oegk.monthly", 78.84), per: "month", url: "https://www.gesundheitskasse.at" },
    { key: "travel", amountEur: null, per: "once", url: "https://international.univie.ac.at/en/" },
  ];
}
export type ThirdPartyCost = Awaited<ReturnType<typeof thirdPartyCosts>>[number];

export function splitPrice(priceCents: number, part1Percent: number) {
  const part1 = Math.round((priceCents * part1Percent) / 100);
  return { part1, part2: priceCents - part1 };
}

const orderInclude = {
  package: true,
  payments: { orderBy: { createdAt: "asc" }, include: { invoice: { select: { id: true, number: true, issuedAt: true, amountCents: true } } } },
  invoices: { orderBy: { sequence: "asc" } },
  case: { select: { id: true, studentId: true, assignedAgentId: true, track: true, stage: true, packageId: true } },
} satisfies Prisma.OrderInclude;

/** The case's order, created from its package on first use (Part 1 due now, Part 2 scheduled or due by stage). */
export async function ensureOrder(caseId: string) {
  const existing = await db.order.findUnique({ where: { caseId }, include: orderInclude });
  if (existing) return existing;
  const c = await db.case.findUniqueOrThrow({ where: { id: caseId }, include: { package: true } });
  if (!c.package) return null;
  const { part1, part2 } = splitPrice(c.package.priceCents, c.package.part1Percent);
  const part2Due = reachedPart2(c.track, c.stage);
  try {
    return await db.order.create({
      data: {
        caseId,
        packageId: c.package.id,
        totalCents: c.package.priceCents,
        thirdPartyCosts: (await thirdPartyCosts(c.track)) as unknown as Prisma.InputJsonValue,
        payments: {
          create: [
            { kind: "PART_1", amountCents: part1, status: "DUE", dueAt: new Date() },
            { kind: "PART_2", amountCents: part2, status: part2Due ? "DUE" : "SCHEDULED", dueAt: part2Due ? new Date(Date.now() + PART2_DUE_DAYS * DAY) : null },
          ],
        },
      },
      include: orderInclude,
    });
  } catch (e) {
    // Two requests raced to create it: the unique caseId keeps one.
    const again = await db.order.findUnique({ where: { caseId }, include: orderInclude });
    if (again) return again;
    throw e;
  }
}
export type OrderView = NonNullable<Awaited<ReturnType<typeof ensureOrder>>>;

function reachedPart2(track: Track, stage: CaseStage) {
  return stage !== "CLOSED" && stageIndex(track, stage) >= stageIndex(track, PART2_TRIGGER_STAGE[track]);
}

/** Called after every stage change: makes Part 2 due once the trigger stage is reached, and tells the student. */
export async function onStageChanged(caseId: string, to: CaseStage) {
  const c = await db.case.findUniqueOrThrow({ where: { id: caseId }, select: { track: true, studentId: true } });
  if (!reachedPart2(c.track, to)) return false;
  const order = await ensureOrder(caseId);
  const p2 = order?.payments.find((p) => p.kind === "PART_2" && p.status === "SCHEDULED");
  if (!p2) return false;
  const changed = await db.payment.updateMany({ where: { id: p2.id, status: "SCHEDULED" }, data: { status: "DUE", dueAt: new Date(Date.now() + PART2_DUE_DAYS * DAY) } });
  if (!changed.count) return false;
  await notify(c.studentId, "part2Due", { key: "part2Due" }, "/app/billing");
  return true;
}

function resource(o: { case: { studentId: string; assignedAgentId: string | null } }) {
  return { studentId: o.case.studentId, assignedAgentId: o.case.assignedAgentId };
}

function paymentLabel(kind: string, pkgName: string) {
  return kind === "PART_1" ? `${pkgName}: part 1 of 2` : kind === "PART_2" ? `${pkgName}: part 2 of 2` : kind === "ADDON" ? `${pkgName}: upgrade` : `${pkgName}: refund`;
}

/** Starts checkout for a due payment of the student's own order. Returns the provider URL to redirect to. */
export async function startCheckout(user: Actor & { email: string }, paymentId: string, locale: string) {
  const p = await db.payment.findUnique({ where: { id: paymentId }, include: { order: { include: { package: true, case: { select: { studentId: true, assignedAgentId: true } } } } } });
  if (!p) throw new Error("Not found");
  assertCan(user, "payment:pay", resource(p.order));
  if (!["DUE", "PENDING", "FAILED"].includes(p.status)) throw new Error("Not payable");
  const provider = getPaymentProvider();
  const target = p.kind === "ADDON" && p.description?.startsWith("upgrade:") ? await db.package.findUnique({ where: { id: p.description.slice(8) } }) : null;
  const name = tr((target ?? p.order.package).name, "en");
  const session = await provider.createCheckout({
    paymentId: p.id,
    amountCents: p.amountCents,
    currency: p.order.currency,
    description: `Study Austria: ${paymentLabel(p.kind, name)}`,
    customerEmail: user.email,
    locale,
    successUrl: `${appUrl()}/${locale}/app/billing/success?session={SESSION_ID}`,
    cancelUrl: `${appUrl()}/${locale}/app/billing?cancelled=1`,
  });
  await db.payment.update({ where: { id: p.id }, data: { status: "PENDING", provider: provider.name, providerSessionId: session.sessionId } });
  return session.url;
}

async function nextInvoiceNumber(tx: Prisma.TransactionClient, issuedAt: Date) {
  const seq = await tx.invoiceSequence.update({ where: { id: "invoice" }, data: { next: { increment: 1 } } });
  const sequence = seq.next - 1;
  return { sequence, number: `${issuedAt.getUTCFullYear()}-${String(sequence).padStart(6, "0")}` };
}

/**
 * The one internal handler for a successful payment (Stripe webhook and mock checkout). Idempotent:
 * a payment is marked paid and invoiced once. Upgrades switch the package; Part 1 activates the order.
 */
export async function handlePaymentSucceeded(sessionId: string, providerPaymentId: string | null) {
  const p = await db.payment.findUnique({ where: { providerSessionId: sessionId }, include: { order: { include: { case: true, package: true } } } });
  if (!p) throw new Error(`Unknown checkout session ${sessionId}`);
  if (p.status === "PAID") return { paymentId: p.id, alreadyPaid: true };
  const now = new Date();
  const invoiceId = await db.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({ where: { id: p.id, status: { not: "PAID" } }, data: { status: "PAID", paidAt: now, providerPaymentId } });
    if (!claimed.count) return null;
    const { sequence, number } = await nextInvoiceNumber(tx, now);
    const inv = await tx.invoice.create({ data: { orderId: p.orderId, paymentId: p.id, number, sequence, amountCents: p.amountCents, issuedAt: now } });
    if (p.kind === "ADDON" && p.description?.startsWith("upgrade:")) {
      // The difference is paid now; Part 2 keeps its amount, so Part 1 + upgrade + Part 2 = the new price.
      const target = await tx.package.findUniqueOrThrow({ where: { id: p.description.slice(8) } });
      await tx.order.update({ where: { id: p.orderId }, data: { packageId: target.id, totalCents: target.priceCents } });
      await tx.case.update({ where: { id: p.order.caseId }, data: { packageId: target.id } });
    }
    const open = await tx.payment.count({ where: { orderId: p.orderId, kind: { in: ["PART_1", "PART_2", "ADDON"] }, status: { notIn: ["PAID", "REFUNDED"] } } });
    await tx.order.update({ where: { id: p.orderId }, data: { status: open === 0 ? "COMPLETED" : "ACTIVE" } });
    return inv.id;
  });
  if (!invoiceId) return { paymentId: p.id, alreadyPaid: true };
  await storeInvoicePdf(invoiceId).catch((e) => console.error("[invoice] pdf failed (generated on download instead)", e));
  const event = p.kind === "PART_1" ? "payment_part1_paid" : p.kind === "PART_2" ? "payment_part2_paid" : null;
  if (event) await trackEvent(event, { userId: p.order.case.studentId, caseId: p.order.caseId, track: p.order.case.track, props: { amountCents: p.amountCents } });
  await notify(p.order.case.studentId, "paymentReceived", { key: "paymentReceived" }, "/app/billing", { email: true });
  return { paymentId: p.id, alreadyPaid: false, invoiceId };
}

/** Builds the invoice PDF and stores it; returns the PDF bytes. */
export async function storeInvoicePdf(invoiceId: string) {
  const pdf = await generateInvoicePdf(invoiceId);
  const key = `invoices/${invoiceId}.pdf`;
  const { getStorage } = await import("@/providers/storage");
  await getStorage().put(key, pdf, "application/pdf");
  await db.invoice.update({ where: { id: invoiceId }, data: { pdfKey: key } });
  return pdf;
}

/** Packages of the same track that cost more than the current one; an upgrade pays the difference. */
export async function upgradeOptions(caseId: string) {
  const c = await db.case.findUniqueOrThrow({ where: { id: caseId }, include: { package: true } });
  if (!c.package) return [];
  const higher = await db.package.findMany({ where: { track: c.track, active: true, priceCents: { gt: c.package.priceCents } }, orderBy: { priceCents: "asc" } });
  return higher.map((p) => ({ pkg: p, differenceCents: p.priceCents - c.package!.priceCents }));
}

/**
 * Upgrade = an ADDON payment for the price difference. Before Part 1 is paid, the order simply switches package
 * (nothing was charged yet). The case switches package once the ADDON is paid.
 */
export async function requestUpgrade(user: Actor & { id: string }, caseId: string, packageId: string) {
  const order = await ensureOrder(caseId);
  if (!order) throw new Error("No package");
  assertCan(user, "payment:pay", resource(order));
  const option = (await upgradeOptions(caseId)).find((o) => o.pkg.id === packageId);
  if (!option) throw new Error("Not an upgrade");
  const part1 = order.payments.find((p) => p.kind === "PART_1");
  if (part1 && part1.status !== "PAID") {
    const nw = splitPrice(option.pkg.priceCents, option.pkg.part1Percent);
    await db.$transaction([
      db.order.update({ where: { id: order.id }, data: { packageId, totalCents: option.pkg.priceCents } }),
      db.case.update({ where: { id: caseId }, data: { packageId } }),
      db.payment.updateMany({ where: { orderId: order.id, kind: "PART_1", status: { not: "PAID" } }, data: { amountCents: nw.part1, status: "DUE", providerSessionId: null } }),
      db.payment.updateMany({ where: { orderId: order.id, kind: "PART_2", status: { not: "PAID" } }, data: { amountCents: nw.part2 } }),
      // An earlier, unpaid upgrade is replaced.
      db.payment.deleteMany({ where: { orderId: order.id, kind: "ADDON", status: { in: ["DUE", "PENDING", "FAILED"] } } }),
    ]);
    await trackEvent("package_selected", { userId: user.id, caseId, props: { packageId, upgrade: true } });
    return { paymentId: part1.id };
  }
  await db.payment.deleteMany({ where: { orderId: order.id, kind: "ADDON", status: { in: ["DUE", "PENDING", "FAILED"] } } });
  const p = await db.payment.create({ data: { orderId: order.id, kind: "ADDON", amountCents: option.differenceCents, status: "DUE", dueAt: new Date(), description: `upgrade:${packageId}` } });
  await trackEvent("package_selected", { userId: user.id, caseId, props: { packageId, upgrade: true } });
  return { paymentId: p.id };
}

/**
 * Records a refund for a paid payment (senior agents only, answering a REFUND request). Refunds the money through
 * the provider, adds a REFUND payment with its own credit note, and marks the original payment refunded when in full.
 */
export async function recordRefund(user: Actor & { id: string }, paymentId: string, amountCents: number, reason: string) {
  const p = await db.payment.findUnique({ where: { id: paymentId }, include: { order: { include: { case: true } } } });
  if (!p) throw new Error("Not found");
  if (!can(user, "refund:approve")) throw new Error("Forbidden");
  if (p.status !== "PAID" || p.kind === "REFUND") throw new Error("Not refundable");
  const refunded = await db.payment.aggregate({ where: { orderId: p.orderId, kind: "REFUND", description: { startsWith: `refund:${p.id}` } }, _sum: { amountCents: true } });
  const left = p.amountCents + (refunded._sum.amountCents ?? 0); // refunds are stored as negative amounts
  if (amountCents <= 0 || amountCents > left) throw new Error("Bad amount");
  const provider = getPaymentProvider();
  const { refundId } = p.provider === provider.name ? await provider.refund(p.providerPaymentId, amountCents) : { refundId: null };
  const now = new Date();
  const invoiceId = await db.$transaction(async (tx) => {
    const r = await tx.payment.create({
      data: { orderId: p.orderId, kind: "REFUND", amountCents: -amountCents, status: "REFUNDED", provider: p.provider, providerPaymentId: refundId, paidAt: now, description: `refund:${p.id}:${reason.slice(0, 200)}` },
    });
    if (amountCents === left) await tx.payment.update({ where: { id: p.id }, data: { status: "REFUNDED" } });
    const { sequence, number } = await nextInvoiceNumber(tx, now);
    const inv = await tx.invoice.create({ data: { orderId: p.orderId, paymentId: r.id, number, sequence, amountCents: -amountCents, issuedAt: now } });
    const stillPaid = await tx.payment.count({ where: { orderId: p.orderId, status: "PAID", kind: { not: "REFUND" } } });
    if (stillPaid === 0) await tx.order.update({ where: { id: p.orderId }, data: { status: "REFUNDED" } });
    return inv.id;
  });
  await storeInvoicePdf(invoiceId).catch((e) => console.error("[invoice] credit note pdf failed", e));
  await audit(user, "payment.refund", "Payment", p.id, { amountCents, reason, refundId });
  await notify(p.order.case.studentId, "refundIssued", { key: "refundIssued" }, "/app/billing");
  return { invoiceId };
}

/** Student or staff with access to the case; staff downloads are audited by the caller. */
export async function invoiceForViewer(user: Actor, invoiceId: string) {
  const inv = await db.invoice.findUnique({ where: { id: invoiceId }, include: { order: { include: { case: { select: { studentId: true, assignedAgentId: true } } } } } });
  if (!inv || !can(user, "payment:read", resource(inv.order))) return null;
  return inv;
}
