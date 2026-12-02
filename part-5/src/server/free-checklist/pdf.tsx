import { Document, Link, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { getTranslations } from "next-intl/server";
import { registerFonts } from "@/server/payments/invoice-pdf";
import { semesterLabel } from "@/lib/semester";
import { plainText as plain } from "@/lib/plain-text";
import type { buildFreeChecklist } from "./service";

const s = StyleSheet.create({
  page: { fontFamily: "DejaVu", fontSize: 10, padding: 44, color: "#111827", lineHeight: 1.4 },
  h1: { fontSize: 18, fontWeight: "bold", marginBottom: 6, lineHeight: 1.2 },
  muted: { color: "#6b7280" },
  item: { marginTop: 10, paddingTop: 8, borderTopWidth: 0.5, borderColor: "#e5e7eb", flexDirection: "row" },
  box: { width: 10, height: 10, borderWidth: 1, borderColor: "#6b7280", marginRight: 8, marginTop: 2 },
  title: { fontWeight: "bold" },
  warn: { color: "#b45309" },
  note: { marginTop: 18, padding: 8, backgroundColor: "#f3f4f6", fontSize: 8.5 },
  link: { color: "#1d4ed8", fontSize: 8.5 },
});

/** The free checklist as a PDF (same content as the on-screen preview). */
export async function renderFreeChecklistPdf(data: Awaited<ReturnType<typeof buildFreeChecklist>>, locale: string): Promise<Buffer> {
  registerFonts();
  const t = await getTranslations({ locale, namespace: "freeChecklist" });
  const tc = await getTranslations({ locale, namespace: "compliance" });
  const date = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Europe/Vienna" }).format(new Date(iso));
  const doc = (
    <Document title={t("pdfTitle")} author="Study Austria" language={locale}>
      <Page size="A4" style={s.page}>
        <Text style={s.h1}>{t("pdfTitle")}</Text>
        <Text style={s.muted}>{t("pdfFor", { university: data.university, semester: semesterLabel(data.semester, locale) })}</Text>
        <Text style={s.muted}>{t("pdfGenerated", { date: date(new Date().toISOString()) })}</Text>
        <Text style={s.muted}>{t("pdfRulesNote")}</Text>
        {data.items.map((i) => (
          <View key={i.key} style={s.item} wrap={false}>
            <View style={s.box} />
            <View style={{ flex: 1 }}>
              <Text style={[s.title, i.warning ? s.warn : {}]}>{plain(i.title)}</Text>
              {i.instructions ? <Text>{plain(i.instructions)}</Text> : null}
              {i.dueAt ? <Text style={s.muted}>{t("due", { date: date(i.dueAt) })}</Text> : null}
              {i.verify ? <Text style={s.warn}>{t("verifyNote")}</Text> : null}
              <Link src={i.sourceUrl} style={s.link}>{i.sourceUrl}</Link>
            </View>
          </View>
        ))}
        <View style={s.note}>
          <Text>{tc("guidanceNote")} {tc("noGuarantee")}</Text>
          <Text>{t("pdfFooter")}</Text>
        </View>
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}
