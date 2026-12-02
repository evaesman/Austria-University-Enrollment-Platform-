import { getTranslations } from "next-intl/server";
import { TriangleAlert } from "lucide-react";
import { legalDoc, type LegalPage } from "@/content/legal";

/** Renders a legal draft with its "check before launch" banner. */
export async function LegalPageView({ page, locale }: { page: LegalPage; locale: string }) {
  const tc = await getTranslations("compliance");
  const doc = legalDoc(page, locale);
  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10" data-testid={`legal-${page}`}>
      <p className="flex items-start gap-2 rounded-md border border-status-amber/40 bg-status-amber-bg p-3 text-sm" role="note" data-testid="legal-draft">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        {tc("draftLegal")}
      </p>
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{doc.title}</h1>
        <p className="text-muted-foreground">{doc.intro}</p>
      </header>
      {doc.sections.map((s) => (
        <section key={s.h} id={s.id} className="flex scroll-mt-20 flex-col gap-2">
          <h2 className="text-lg font-semibold">{s.h}</h2>
          {s.p.length > 2 ? (
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed">{s.p.map((x) => <li key={x}>{x}</li>)}</ul>
          ) : (
            s.p.map((x) => <p key={x} className="text-sm leading-relaxed">{x}</p>)
          )}
        </section>
      ))}
    </article>
  );
}
