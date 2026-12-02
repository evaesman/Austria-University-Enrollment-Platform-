import type { Prisma } from "@prisma/client";
import { configValues } from "./catalogue";
import type { SeedCtx } from "./seed";

const cfg = (key: string) => Number(configValues.find((c) => c.key === key)?.value ?? 0);

function costs(track: "A" | "B") {
  return track === "A"
    ? [
        { key: "tuition", amountEur: cfg("tuition.nonEu.semester"), per: "semester", url: "https://studieren.univie.ac.at/en/tuition-fee/" },
        { key: "oeh", amountEur: cfg("oeh.fee.semester"), per: "semester", url: "https://www.oeh.ac.at" },
        { key: "permitFee", amountEur: cfg("permit.fee"), per: "once", url: "https://www.migration.gv.at" },
        { key: "insurance", amountEur: cfg("insurance.oegk.monthly"), per: "month", url: "https://www.gesundheitskasse.at" },
        { key: "apostille", amountEur: null, per: "document", url: "https://www.bmeia.gv.at" },
        { key: "translation", amountEur: null, per: "page", url: "https://www.gerichts-sv.at" },
      ]
    : [
        { key: "oeh", amountEur: cfg("oeh.fee.semester"), per: "semester", url: "https://www.oeh.ac.at" },
        { key: "insurance", amountEur: cfg("insurance.oegk.monthly"), per: "month", url: "https://www.gesundheitskasse.at" },
        { key: "travel", amountEur: null, per: "once", url: "https://international.univie.ac.at/en/" },
      ];
}

/**
 * Orders for the seed students (mock payments, marked as test payments on the invoice):
 * Ivan has Part 1 due (e2e test 3 pays it); Olga, Oksana and Lena paid Part 1. Part 2 is scheduled for all.
 * Invoice PDFs are generated on first download.
 */
export async function seedPayments({ db, students }: SeedCtx) {
  let seq = 1;
  const year = new Date().getUTCFullYear();
  for (const s of students) {
    const c = await db.case.findUniqueOrThrow({ where: { id: s.caseId }, include: { package: true } });
    if (!c.package) continue;
    const part1 = Math.round((c.package.priceCents * c.package.part1Percent) / 100);
    const paid = !s.email.startsWith("ivan.");
    const paidAt = new Date(Date.now() - 20 * 86_400_000);
    const order = await db.order.create({
      data: {
        caseId: c.id,
        packageId: c.package.id,
        totalCents: c.package.priceCents,
        status: paid ? "ACTIVE" : "PENDING",
        thirdPartyCosts: costs(c.track) as Prisma.InputJsonValue,
        payments: {
          create: [
            { kind: "PART_1", amountCents: part1, status: paid ? "PAID" : "DUE", dueAt: paid ? paidAt : new Date(), paidAt: paid ? paidAt : null, provider: paid ? "mock" : null, providerSessionId: paid ? `mock_seed_${c.id}` : null, providerPaymentId: paid ? `mock_pi_seed_${c.id}` : null },
            { kind: "PART_2", amountCents: c.package.priceCents - part1, status: "SCHEDULED" },
          ],
        },
      },
      include: { payments: true },
    });
    if (paid) {
      const p1 = order.payments.find((p) => p.kind === "PART_1")!;
      await db.invoice.create({ data: { orderId: order.id, paymentId: p1.id, number: `${year}-${String(seq).padStart(6, "0")}`, sequence: seq, amountCents: part1, issuedAt: paidAt } });
      seq++;
    }
  }
  await db.invoiceSequence.update({ where: { id: "invoice" }, data: { next: seq } });
}
