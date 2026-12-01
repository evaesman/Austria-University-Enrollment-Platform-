import { getTranslations } from "next-intl/server";
import { Hammer } from "lucide-react";
import { EmptyState, PageHeader } from "./states";

// TODO(mvp): interim screen until the section's milestone lands (tracked in TODO.md).
export async function SectionPlaceholder({ title, milestone }: { title: string; milestone: string }) {
  const t = await getTranslations("placeholder");
  return (
    <>
      <PageHeader title={title} />
      <EmptyState icon={Hammer} title={t("title", { section: title })} body={t("body", { milestone })} />
    </>
  );
}
