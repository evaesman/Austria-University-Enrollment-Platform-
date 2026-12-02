import path from "node:path";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { db } from "@/lib/db";
import { COMPANY } from "@/lib/company";
import { tr } from "@/lib/utils";

// DejaVu Sans covers Latin and Cyrillic (package names, student names). License: assets/fonts/DejaVu-LICENSE.txt.
let fontsReady = false;
export function registerFonts() {
  if (fontsReady) return;
  const dir = path.join(process.cwd(), "assets", "fonts");
  Font.register({ family: "DejaVu", fonts: [{ src: path.join(dir, "DejaVuSans.ttf") }, { src: path.join(dir, "DejaVuSans-Bold.ttf"), fontWeight: "bold" }] });
  Font.registerHyphenationCallback((w) => [w]);
  fontsReady = true;
}

const s = StyleSheet.create({
  page: { fontFamily: "DejaVu", fontSize: 9.5, padding: 48, color: "#111827", lineHeight: 1.4 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  h1: { fontSize: 18, fontWeight: "bold", marginBottom: 8, lineHeight: 1.2 },
  muted: { color: "#6b7280" },
  section: { marginTop: 18 },
  th: { flexDirection: "row", borderBottomWidth: 1, borderColor: "#d1d5db", paddingBottom: 4, fontWeight: "bold" },
  tr: { flexDirection: "row", paddingVertical: 4, borderBottomWidth: 0.5, borderColor: "#e5e7eb" },
  c1: { flex: 1 },
  c2: { width: 90, textAlign: "right" },
  total: { flexDirection: "row", justifyContent: "flex-end", marginTop: 8, fontSize: 11, fontWeight: "bold" },
  box: { marginTop: 18, padding: 8, backgroundColor: "#f3f4f6" },
  draft: { marginTop: 18, color: "#b45309" },
});

const eur = (cents: number) => new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR" }).format(cents / 100);
const date = (d: Date) => new Intl.DateTimeFormat("de-AT", { dateStyle: "medium", timeZone: "Europe/Vienna" }).format(d);

const KIND_LABEL: Record<string, string> = {
  PART_1: "Teil 1 von 2 / Part 1 of 2",
  PART_2: "Teil 2 von 2 / Part 2 of 2",
  ADDON: "Upgrade (Differenzbetrag / price difference)",
  REFUND: "Gutschrift / Refund",
};
const COST_LABEL: Record<string, string> = {
  tuition: "Studienbeitrag / Tuition fee",
  oeh: "ÖH-Beitrag / Students' union fee",
  permitFee: "Aufenthaltsbewilligung / Residence permit fee",
  insurance: "Krankenversicherung / Health insurance",
  apostille: "Apostille",
  translation: "Beglaubigte Übersetzung / Certified translation",
  travel: "Reise / Travel",
};
const PER: Record<string, string> = { semester: "/ Semester", month: "/ Monat, month", once: "", document: "/ Dokument", page: "/ Seite, page" };

/** Austrian invoice (§ 11 UStG fields) or credit note, in German and English. Third-party costs are information only. */
export async function generateInvoicePdf(invoiceId: string): Promise<Buffer> {
  registerFonts();
  const inv = await db.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: {
      payment: true,
      order: { include: { package: true, case: { include: { student: { select: { name: true, email: true } } } } } },
    },
  });
  const p = inv.payment;
  const refund = p.kind === "REFUND";
  const upgradeTo = p.kind === "ADDON" && p.description?.startsWith("upgrade:") ? await db.package.findUnique({ where: { id: p.description.slice(8) } }) : null;
  const refundOf = refund && p.description?.startsWith("refund:") ? await db.invoice.findUnique({ where: { paymentId: p.description.split(":")[1] } }) : null;
  const pkgName = `${tr((upgradeTo ?? inv.order.package).name, "de")} (Track ${inv.order.package.track})`;
  const costs = (inv.order.thirdPartyCosts ?? []) as { key: string; amountEur: number | null; per: string; url: string }[];
  const student = inv.order.case.student;

  const doc = (
    <Document title={`${refund ? "Gutschrift" : "Rechnung"} ${inv.number}`} author={COMPANY.name}>
      <Page size="A4" style={s.page}>
        <View style={s.row}>
          <View>
            <Text style={{ fontWeight: "bold" }}>{COMPANY.name}</Text>
            <Text>{COMPANY.address}</Text>
            <Text>{COMPANY.email}</Text>
            <Text>UID: {COMPANY.vatId}</Text>
            <Text>{COMPANY.register}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={s.h1}>{refund ? "Gutschrift / Credit note" : "Rechnung / Invoice"}</Text>
            <Text>Nr. / No.: {inv.number}</Text>
            <Text>Datum / Date: {date(inv.issuedAt)}</Text>
            <Text>Leistungsdatum / Date of service: {date(p.paidAt ?? inv.issuedAt)}</Text>
            {refundOf && <Text>Zu Rechnung / For invoice: {refundOf.number}</Text>}
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.muted}>Rechnungsempfänger / Billed to</Text>
          <Text>{student.name || student.email}</Text>
          <Text>{student.email}</Text>
        </View>

        <View style={s.section}>
          <View style={s.th}>
            <Text style={s.c1}>Leistung / Service</Text>
            <Text style={s.c2}>Betrag / Amount</Text>
          </View>
          <View style={s.tr}>
            <Text style={s.c1}>
              Beratungs- und Begleitpaket „{pkgName}“, {KIND_LABEL[p.kind]}
              {refund && p.description ? `\n${p.description.split(":").slice(2).join(":")}` : ""}
            </Text>
            <Text style={s.c2}>{eur(inv.amountCents)}</Text>
          </View>
          <View style={s.total}>
            <Text>Gesamt / Total: {eur(inv.amountCents)}</Text>
          </View>
          <Text style={[s.muted, { marginTop: 6 }]}>{COMPANY.vatNote}</Text>
          {!refund && <Text style={s.muted}>Bezahlt am / Paid on {date(p.paidAt ?? inv.issuedAt)}{p.provider === "mock" ? " (Testzahlung / test payment)" : ""}.</Text>}
        </View>

        {!refund && costs.length > 0 && (
          <View style={s.box}>
            <Text style={{ fontWeight: "bold", marginBottom: 4 }}>Kosten Dritter, nur zur Information (nicht verrechnet) / Third-party costs, for information only (not charged)</Text>
            {costs.map((c) => (
              <View key={c.key} style={s.row}>
                <Text style={s.c1}>{COST_LABEL[c.key] ?? c.key} ({c.url.replace(/^https?:\/\//, "")})</Text>
                <Text style={{ width: 150, textAlign: "right" }}>{c.amountEur != null ? `${eur(Math.round(c.amountEur * 100))} ${PER[c.per] ?? ""}` : "variabel / varies"}</Text>
              </View>
            ))}
            <Text style={[s.muted, { marginTop: 4 }]}>Diese Beträge zahlen Sie direkt an die jeweilige Stelle. Wir schlagen nichts auf. / You pay these directly to the institution. We add no mark-up.</Text>
          </View>
        )}

        <Text style={[s.muted, s.section]}>
          Beratung und Orientierung, keine Rechtsberatung. Keine Garantie für Zulassung, Visum oder Erasmus-Platz. / Guidance only, not legal advice. No guarantee of admission, a visa or an Erasmus place.
        </Text>
        {COMPANY.isPlaceholder && <Text style={s.draft}>ENTWURF: Firmendaten sind Platzhalter. / DRAFT: company data are placeholders.</Text>}
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}
