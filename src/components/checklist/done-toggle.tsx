"use client";
import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { setChecklistItemDone } from "@/server/checklist/actions";

export function DoneToggle({ itemId, done }: { itemId: string; done: boolean }) {
  const t = useTranslations("checklist");
  const [pending, start] = useTransition();
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
      <Checkbox
        checked={done}
        disabled={pending}
        data-testid={`done-${itemId}`}
        onCheckedChange={(v) =>
          start(async () => {
            const r = await setChecklistItemDone(itemId, v === true);
            if (!r.ok) toast.error(t("cannotMark"));
          })
        }
      />
      {t("markDone")}
    </label>
  );
}
