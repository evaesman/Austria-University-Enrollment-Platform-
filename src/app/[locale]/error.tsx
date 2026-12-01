"use client";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/app/states";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("common");
  return (
    <main id="main" className="mx-auto max-w-lg p-6">
      <ErrorState title={t("errorTitle")} body={t("errorBody")}>
        <Button onClick={reset}>{t("retry")}</Button>
      </ErrorState>
    </main>
  );
}
