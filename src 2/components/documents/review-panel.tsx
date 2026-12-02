"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { reviewDocumentAction } from "@/server/documents/actions";
import type { ReturnReason } from "@/server/documents/service";

/** Approve / return with a comment. Comment templates come in the student's language. */
export function ReviewPanel({ documentId, templates, studentLocale }: { documentId: string; templates: { key: string; label: string; text: string }[]; studentLocale: string }) {
  const t = useTranslations("documents.review");
  const router = useRouter();
  const [note, setNote] = React.useState("");
  const [pending, start] = React.useTransition();
  const openedAt = React.useRef(Date.now());
  const noteId = React.useId();

  function submit(decision: "APPROVE" | "RETURN") {
    if (decision === "RETURN" && !note.trim()) return toast.error(t("noteRequired"));
    start(async () => {
      const humanSeconds = Math.round((Date.now() - openedAt.current) / 1000);
      // A template counts as a reason when its text is still in the comment.
      const reasons = templates.filter((tpl) => note.includes(tpl.text.trim())).map((tpl) => tpl.key) as ReturnReason[];
      const r = await reviewDocumentAction({ documentId, decision, note: note.trim() || undefined, humanSeconds, reasons });
      if (r.ok) {
        toast.success(decision === "APPROVE" ? t("approved") : t("returned"));
        setNote("");
        router.refresh();
      } else toast.error(t.has(`errors.${r.error}`) ? t(`errors.${r.error}`) : t("errors.unknown"));
    });
  }

  return (
    <div className="flex flex-col gap-3" data-testid="review-panel">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={noteId}>{t("comment", { lang: studentLocale.toUpperCase() })}</Label>
        <Textarea id={noteId} rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("commentPlaceholder")} data-testid="review-note-input" />
      </div>
      <div className="flex flex-wrap gap-1.5" aria-label={t("templates")}>
        {templates.map((tpl) => (
          <button
            key={tpl.key}
            type="button"
            className="rounded-full border px-2.5 py-1 text-xs hover:bg-muted"
            onClick={() => setNote((n) => (n ? `${n}\n${tpl.text}` : tpl.text))}
            data-template={tpl.key}
          >
            {tpl.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => submit("APPROVE")} disabled={pending} data-testid="approve-doc"><Check />{t("approve")}</Button>
        <Button variant="outline" onClick={() => submit("RETURN")} disabled={pending} data-testid="return-doc"><Undo2 />{t("return")}</Button>
      </div>
    </div>
  );
}
