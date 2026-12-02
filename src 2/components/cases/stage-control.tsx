"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { setStageAction } from "@/server/cases/actions";

export function StageControl({ caseId, stage, stages }: { caseId: string; stage: string; stages: string[] }) {
  const t = useTranslations("cases.stageControl");
  const ts = useTranslations("stages");
  const router = useRouter();
  const [value, setValue] = React.useState(stage);
  const [busy, setBusy] = React.useState(false);
  return (
    <div className="flex flex-wrap items-end gap-2" data-testid="stage-control">
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("label")}
        <NativeSelect className="h-9 w-auto" value={value} onChange={(e) => setValue(e.target.value)} data-testid="stage-select">
          {stages.map((s) => (
            <option key={s} value={s}>{ts(s)}</option>
          ))}
        </NativeSelect>
      </label>
      <Button
        size="sm"
        variant="outline"
        disabled={busy || value === stage}
        data-testid="stage-save"
        onClick={async () => {
          setBusy(true);
          const r = await setStageAction({ caseId, stage: value });
          setBusy(false);
          if (!r.ok) return void toast.error(t("failed"));
          toast.success(t("saved"));
          router.refresh();
        }}
      >
        {t("save")}
      </Button>
    </div>
  );
}
