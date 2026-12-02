"use client";
import { useTranslations } from "next-intl";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useRouter } from "@/i18n/navigation";

/** URL-driven detail drawer: open while `?program=` is set; closing removes it. */
export function ProgramDrawer({ title, subtitle, closeHref, children }: { title: string; subtitle: string; closeHref: string; children: React.ReactNode }) {
  const t = useTranslations("common");
  const router = useRouter();
  return (
    <Sheet open onOpenChange={(open) => !open && router.replace(closeHref, { scroll: false })}>
      <SheetContent closeLabel={t("close")} data-testid="program-drawer" aria-describedby="program-drawer-sub">
        <div className="flex flex-col gap-1 pr-8">
          <SheetTitle className="text-xl font-semibold">{title}</SheetTitle>
          <SheetDescription id="program-drawer-sub" className="text-sm text-muted-foreground">{subtitle}</SheetDescription>
        </div>
        <div className="mt-6 flex flex-col gap-6">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
