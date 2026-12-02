import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/app/states";
import { RuleEditor } from "@/components/rules/rule-editor";
import { rulePageData } from "@/components/rules/rule-page-data";
import { requireUser } from "@/lib/session";
import { can } from "@/lib/permissions";

export default async function NewRulePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("rules");
  const { owners, sampleCases } = await rulePageData();
  return (
    <>
      <PageHeader title={t("newRule")} />
      <RuleEditor
        owners={owners}
        sampleCases={sampleCases}
        canWrite={can(user, "rules:write")}
        canPublish={can(user, "rules:publish")}
        initial={{
          key: "A.",
          track: "A",
          title: { en: "", ru: "", uk: "", de: "" },
          description: { en: "", ru: "", uk: "", de: "" },
          conditions: { all: [{ fact: "track", op: "eq", value: "A" }] },
          produces: { category: "DOCUMENT", order: 100 },
          sourceUrl: "https://",
          sourceName: "",
          ownerId: user.id,
          reviewIntervalDays: 180,
          verify: false,
        }}
      />
    </>
  );
}
