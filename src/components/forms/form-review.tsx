"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, Loader2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { reviewFormAction } from "@/server/forms/actions";

export function FormReviewPanel({ formId }: { formId: string }) {
  const t = useTranslations("forms");
  const router = useRouter();
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState<"APPROVE" | "RETURN" | null>(null);
  const opened = React.useRef(Date.now());
  const act = async (decision: "APPROVE" | "RETURN") => {
    if (decision === "RETURN" && !note.trim()) {
      toast.error(t("review.noteRequired"));
      return;
    }
    setBusy(decision);
    const r = await reviewFormAction({ formId, decision, note, humanSeconds: Math.round((Date.now() - opened.current) / 1000) });
    setBusy(null);
    if (!r.ok) return toast.error(t("errors.failed"));
    toast.success(decision === "APPROVE" ? t("review.approved") : t("review.returned"));
    router.refresh();
  };
  return (
    <div className="flex flex-col gap-3" data-testid="form-review">
      <Label htmlFor="form-note">{t("review.note")}</Label>
      <Textarea id="form-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} data-testid="form-review-note" />
      <div className="flex flex-wrap gap-2">
        <Button disabled={!!busy} onClick={() => act("APPROVE")} data-testid="form-approve">
          {busy === "APPROVE" ? <Loader2 className="animate-spin" /> : <Check />}
          {t("review.approve")}
        </Button>
        <Button variant="outline" disabled={!!busy} onClick={() => act("RETURN")} data-testid="form-return">
          {busy === "RETURN" ? <Loader2 className="animate-spin" /> : <Undo2 />}
          {t("review.return")}
        </Button>
      </div>
    </div>
  );
}
