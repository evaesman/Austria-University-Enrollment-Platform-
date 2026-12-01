"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckCircle2, TriangleAlert, Undo2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { assignCasesAction, closeExceptionAction, markExceptionAction } from "@/server/cases/actions";

/** "Mark as exception" on the case overview. A reason is required. */
export function MarkException({ caseId }: { caseId: string }) {
  const t = useTranslations("exceptions.mark");
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const id = React.useId();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" data-testid="mark-exception"><TriangleAlert />{t("button")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const r = await markExceptionAction({ caseId, reason });
            setBusy(false);
            if (!r.ok) return void toast.error(t(r.error === "reasonRequired" ? "reasonRequired" : "failed"));
            toast.success(t("done"));
            setOpen(false);
            setReason("");
            router.refresh();
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>{t("reason")}</Label>
            <Textarea id={id} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} data-testid="exception-reason" />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={busy || reason.trim().length < 3} data-testid="exception-submit">{t("submit")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Resolve an exception, or return the case to the normal flow (hands an escalated chat back to the AI). */
export function CloseException({ caseId, canReturn }: { caseId: string; canReturn: boolean }) {
  const t = useTranslations("exceptions.close");
  const router = useRouter();
  const [mode, setMode] = React.useState<"resolve" | "return" | null>(null);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const id = React.useId();
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => setMode("resolve")} data-testid="exception-resolve"><CheckCircle2 />{t("resolve")}</Button>
        {canReturn && <Button size="sm" variant="ghost" onClick={() => setMode("return")} data-testid="exception-return"><Undo2 />{t("returnToFlow")}</Button>}
      </div>
      <Dialog open={mode !== null} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{mode === "return" ? t("returnTitle") : t("resolveTitle")}</DialogTitle>
            <DialogDescription>{mode === "return" ? t("returnDescription") : t("resolveDescription")}</DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const r = await closeExceptionAction({ caseId, note, returnToFlow: mode === "return" });
              setBusy(false);
              if (!r.ok) return void toast.error(t(r.error === "noteRequired" ? "noteRequired" : "failed"));
              toast.success(t("done"));
              setMode(null);
              setNote("");
              router.refresh();
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={id}>{t("note")}</Label>
              <Textarea id={id} rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} data-testid="exception-note" />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={busy || note.trim().length < 3} data-testid="exception-close-submit">{t("submit")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Reassign one case (senior agents and admins). */
export function AssignCase({ caseId, current, agents }: { caseId: string; current: string | null; agents: { value: string; label: string }[] }) {
  const t = useTranslations("cases.queue");
  const router = useRouter();
  const [value, setValue] = React.useState(current ?? "none");
  const [busy, setBusy] = React.useState(false);
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("agent")}
        <NativeSelect className="h-9 w-auto" value={value} onChange={(e) => setValue(e.target.value)} data-testid="assign-select">
          <option value="none">{t("unassign")}</option>
          {agents.map((a) => (
            <option key={a.value} value={a.value}>{a.label}</option>
          ))}
        </NativeSelect>
      </label>
      <Button
        size="sm"
        variant="outline"
        disabled={busy || value === (current ?? "none")}
        data-testid="assign-save"
        onClick={async () => {
          setBusy(true);
          const r = await assignCasesAction({ caseIds: [caseId], agentId: value === "none" ? null : value });
          setBusy(false);
          if (!r.ok) return void toast.error(t("errors.unknown"));
          toast.success(t("assigned", { count: r.changed ?? 0 }));
          router.refresh();
        }}
      >
        <UserPlus />
        {t("assign")}
      </Button>
    </div>
  );
}
