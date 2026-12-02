import type { Metadata } from "next";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Quote } from "lucide-react";
import { EmptyState } from "@/components/app/states";
import { Badge } from "@/components/ui/badge";
import { listStories } from "@/server/content/guides";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "stories" });
  return { title: t("title") };
}

/** P6: only approved stories with consent; first name only. No made-up testimonials. */
export default async function StoriesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("stories");
  const format = await getFormatter();
  const stories = await listStories(locale);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </header>
      {stories.length === 0 ? (
        <EmptyState icon={Quote} title={t("empty")} />
      ) : (
        <ul className="flex flex-col gap-4">
          {stories.map((s) => (
            <li key={s.id} className="rounded-lg border bg-card p-5" data-testid="story" data-dev-sample={s.isDevSample ? "1" : "0"}>
              {s.isDevSample && <Badge variant="amber" className="mb-2">{t("devSample")}</Badge>}
              <blockquote className="whitespace-pre-line">{s.body}</blockquote>
              <p className="mt-3 text-sm text-muted-foreground">{(s.author.name ?? "").split(" ")[0]} · {format.dateTime(s.createdAt, { month: "long", year: "numeric" })}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
