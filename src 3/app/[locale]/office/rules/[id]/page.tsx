import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/states";
import { Badge } from "@/components/ui/badge";
import { StatusChip } from "@/components/app/status-chip";
import { RuleEditor } from "@/components/rules/rule-editor";
import { rulePageData } from "@/components/rules/rule-page-data";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { isDueForReview } from "@/server/rules/review";
import type { RuleFormInput } from "@/lib/schemas/rule";
import { tr } from "@/lib/utils";

export default async function RuleDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("rules");
  const tc = await getTranslations("common");
  const format = await getFormatter();
  const rule = await db.rule.findUnique({ where: { id } });
  if (!rule) notFound();
  const versions = await db.rule.findMany({ where: { key: rule.key }, orderBy: { version: "desc" }, select: { id: true, version: true, status: true, updatedAt: true } });
  const { owners, sampleCases } = await rulePageData();
  const initial: RuleFormInput & { status: string; version: number } = {
    id: rule.id,
    key: rule.key,
    track: rule.track,
    title: rule.title as RuleFormInput["title"],
    description: rule.description as RuleFormInput["description"],
    conditions: rule.conditions as RuleFormInput["conditions"],
    produces: rule.produces as RuleFormInput["produces"],
    sourceUrl: rule.sourceUrl,
    sourceName: rule.sourceName,
    ownerId: rule.ownerId,
    reviewIntervalDays: rule.reviewIntervalDays,
    verify: rule.verify,
    status: rule.status,
    version: rule.version,
  };
  return (
    <>
      <PageHeader
        title={tr(rule.title, locale)}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <code className="text-xs">{rule.key} v{rule.version}</code>
            <StatusChip status={rule.status} label={t(`status.${rule.status}`)} />
            {rule.verify && <Badge variant="amber">{tc("verify")}</Badge>}
            <span>{tc("lastChecked", { date: format.dateTime(rule.lastCheckedAt, { dateStyle: "medium" }) })}</span>
            {isDueForReview(rule) && <Badge variant="red">{t("dueForReview")}</Badge>}
          </span>
        }
      />
      {versions.length > 1 && (
        <nav aria-label={t("versions")} className="mb-4 flex flex-wrap gap-2 text-sm">
          <span className="text-muted-foreground">{t("versions")}:</span>
          {versions.map((v) => (
            <Link key={v.id} href={`/office/rules/${v.id}`} className={v.id === rule.id ? "font-semibold" : "text-primary hover:underline"}>
              v{v.version} ({t(`status.${v.status}`)})
            </Link>
          ))}
        </nav>
      )}
      <RuleEditor initial={initial} owners={owners} sampleCases={sampleCases} canWrite={can(user, "rules:write")} canPublish={can(user, "rules:publish")} />
    </>
  );
}
