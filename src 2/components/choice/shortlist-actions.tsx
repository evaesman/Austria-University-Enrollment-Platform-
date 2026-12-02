"use client";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Target, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DiffList } from "@/components/profile/profile-form";
import { useRouter } from "@/i18n/navigation";
import { previewTargetAction, removeFromShortlistAction, saveToShortlistAction, setTargetAction } from "@/server/shortlist/actions";

type Preview = Extract<Awaited<ReturnType<typeof previewTargetAction>>, { ok: true }>;

/** S3 row actions: "Set as target" (dry-run preview of checklist changes first) and "Remove". */
export function ShortlistActions({ id, isTarget, name }: { id: string; isTarget: boolean; name: string }) {
  const t = useTranslations("choice");
  const tp = useTranslations("profile");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string>();

  const apply = () =>
    start(async () => {
      const r = await setTargetAction(id);
      if (!r.ok) return setError(r.error);
      setPreview(null);
      router.refresh();
    });

  const ask = () =>
    start(async () => {
      setError(undefined);
      const r = await previewTargetAction(id, locale);
      if (!r.ok) return setError(r.error);
      // Nothing changes on the checklist: no need to ask.
      if (r.summary.isEmpty) {
        const s = await setTargetAction(id);
        if (!s.ok) return setError(s.error);
        router.refresh();
      } else setPreview(r);
    });

  const remove = () =>
    start(async () => {
      const r = await removeFromShortlistAction(id);
      if (!r.ok) return setError(r.error);
      router.refresh();
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!isTarget && (
        <Button type="button" size="sm" onClick={ask} disabled={pending} data-testid="set-target">
          <Target className="size-4" aria-hidden />{t("setTarget")}
        </Button>
      )}
      {!isTarget && (
        <Button type="button" size="sm" variant="ghost" onClick={remove} disabled={pending} data-testid="shortlist-remove" aria-label={t("removeLabel", { name })}>
          <Trash2 className="size-4" aria-hidden />{t("remove")}
        </Button>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{t(`errors.${error}`)}</p>}
      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent closeLabel={tc("close")}>
          <DialogHeader>
            <DialogTitle>{t("previewTitle", { name })}</DialogTitle>
            <DialogDescription data-testid="diff-summary">
              {tp("diffSummary", { added: preview?.summary.added ?? 0, removed: preview?.summary.removed ?? 0, changed: preview?.summary.changed ?? 0 })}
            </DialogDescription>
          </DialogHeader>
          {preview && (
            <div className="flex max-h-72 flex-col gap-3 overflow-y-auto text-sm">
              {preview.diff.added.length > 0 && <DiffList title={tp("diffAdded")} items={preview.diff.added} tone="text-status-green" sign="+" />}
              {preview.diff.removed.length > 0 && <DiffList title={tp("diffRemoved")} items={preview.diff.removed} tone="text-status-red" sign="−" />}
              {preview.diff.changed.length > 0 && <DiffList title={tp("diffChanged")} items={preview.diff.changed} tone="text-status-amber" sign="~" />}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreview(null)}>{tc("cancel")}</Button>
            <Button onClick={apply} disabled={pending} data-testid="diff-apply">{t("confirmTarget")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Track B: save an Erasmus partner to the shortlist from the partner list. */
export function SavePartner({ partnerId, saved }: { partnerId: string; saved: boolean }) {
  const t = useTranslations("programs");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="flex flex-col gap-1">
      <Button
        size="sm"
        variant={saved ? "secondary" : "outline"}
        disabled={saved || pending}
        data-testid="save-partner"
        onClick={() =>
          start(async () => {
            const r = await saveToShortlistAction({ partnerId });
            if (r.ok) router.refresh();
            else setError(r.error);
          })
        }
      >
        {saved ? t("saved") : t("save")}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">{t(`errors.${error}`)}</p>}
    </div>
  );
}
