import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft, ExternalLink, TriangleAlert } from "lucide-react";
import { Markdown } from "@/components/app/markdown";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { getGuide } from "@/server/content/guides";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  const g = await getGuide(slug, locale);
  return g ? { title: g.title, description: g.summary ?? undefined } : {};
}

export default async function GuidePage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const g = await getGuide(slug, locale);
  if (!g) notFound();
  const t = await getTranslations("guides");
  const tc = await getTranslations("compliance");
  const format = await getFormatter();
  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10" data-testid="guide">
      <Link href="/guides" className="inline-flex items-center gap-1 text-sm text-primary hover:underline"><ArrowLeft className="size-4" aria-hidden />{t("back")}</Link>
      {g.isDraft && (
        <p className="flex items-start gap-2 rounded-md border border-status-amber/40 bg-status-amber-bg p-3 text-sm" role="note" data-testid="guide-draft">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{t("draftNote")}
        </p>
      )}
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{g.title}</h1>
        {g.summary && <p className="text-lg text-muted-foreground">{g.summary}</p>}
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {g.locale !== locale && <Badge variant="grey">{t("englishOnly")}</Badge>}
          <span data-testid="guide-last-checked">{t("lastChecked", { date: format.dateTime(g.lastCheckedAt, { dateStyle: "medium" }) })}</span>
        </p>
      </header>
      <Markdown className="prose-h3:mt-6 prose-h3:mb-2">{g.body}</Markdown>
      <section className="flex flex-col gap-2 rounded-lg border bg-card p-4" data-testid="guide-sources">
        <h2 className="font-medium">{t("sources")}</h2>
        <ul className="flex flex-col gap-1 text-sm">
          {g.sourceUrls.map((u) => (
            <li key={u}><a href={u} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-primary hover:underline"><ExternalLink className="size-3 shrink-0" aria-hidden />{u}</a></li>
          ))}
        </ul>
      </section>
      <p className="text-xs text-muted-foreground">{tc("guidanceNote")}</p>
    </article>
  );
}
