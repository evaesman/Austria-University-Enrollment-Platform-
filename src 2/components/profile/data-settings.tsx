"use client";
import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Download, Trash2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cancelAccountDeletion, requestAccountDeletion } from "@/server/account/actions";

/** Export my data (ZIP) and delete my account (7-day grace period, can be cancelled). */
export function DataSettings({ deletionDate }: { deletionDate: string | null }) {
  const t = useTranslations("profile.data");
  const format = useFormatter();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-col gap-4 border-t pt-6">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t("exportTitle")}</p>
        <p className="text-sm text-muted-foreground">{t("exportBody")}</p>
        <Button asChild variant="outline" className="w-fit">
          <a href="/api/account/export" download data-testid="export-data"><Download />{t("exportButton")}</a>
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t("deleteTitle")}</p>
        {deletionDate ? (
          <div className="flex flex-col gap-3 rounded-md border border-status-red/40 bg-status-red-bg p-3 text-sm" role="status" data-testid="deletion-scheduled">
            <p>{t("scheduled", { date: format.dateTime(new Date(deletionDate), { dateStyle: "long" }) })}</p>
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  await cancelAccountDeletion();
                  toast.success(t("cancelled"));
                  router.refresh();
                })
              }
            >
              <Undo2 />{t("cancel")}
            </Button>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{t("deleteBody")}</p>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="w-fit text-destructive"><Trash2 />{t("deleteButton")}</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("confirmTitle")}</DialogTitle>
                  <DialogDescription>{t("confirmBody")}</DialogDescription>
                </DialogHeader>
                <form
                  className="flex flex-col gap-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    start(async () => {
                      const r = await requestAccountDeletion(password);
                      if (!r.ok) return void toast.error(t("wrongPassword"));
                      setOpen(false);
                      setPassword("");
                      toast.success(t("requested"));
                      router.refresh();
                    });
                  }}
                >
                  <FormField id="delete-password" label={t("password")}>
                    <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  </FormField>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>{t("keep")}</Button>
                    <Button type="submit" variant="destructive" disabled={pending || !password}>{t("confirmButton")}</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </>
        )}
      </div>
    </div>
  );
}
