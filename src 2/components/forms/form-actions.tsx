"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { markSubmittedAction } from "@/server/forms/actions";

export function PrintButton({ label }: { label: string }) {
  return (
    <Button variant="outline" size="sm" className="print:hidden" onClick={() => window.print()} data-testid="form-print">
      <Printer />
      {label}
    </Button>
  );
}

export function SubmittedButton({ formId, label, confirmText }: { formId: string; label: string; confirmText: string }) {
  const t = useTranslations("forms");
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  return (
    <>
      <Button className="w-fit" onClick={() => setOpen(true)} data-testid="form-mark-submitted">
        <CheckCircle2 />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>{confirmText}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>{t("cancel")}</Button>
            <Button
              disabled={busy}
              data-testid="form-mark-submitted-confirm"
              onClick={async () => {
                setBusy(true);
                const r = await markSubmittedAction(formId);
                setBusy(false);
                if (!r.ok) {
                  toast.error(t("errors.failed"));
                  return;
                }
                setOpen(false);
                toast.success(t("submittedDone"));
                router.refresh();
              }}
            >
              {busy && <Loader2 className="animate-spin" />}
              {t("confirmSubmitted")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
