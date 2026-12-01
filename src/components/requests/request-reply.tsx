"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { replyRequestAction } from "@/server/requests/actions";

export function RequestReply({ requestId, staff, currentStatus }: { requestId: string; staff: boolean; currentStatus: string }) {
  const t = useTranslations("requests");
  const router = useRouter();
  const [body, setBody] = React.useState("");
  const [status, setStatus] = React.useState(currentStatus === "OPEN" ? "WAITING_STUDENT" : currentStatus);
  const [busy, setBusy] = React.useState(false);
  return (
    <form
      className="flex flex-col gap-3"
      data-testid="request-reply"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await replyRequestAction({ requestId, body, status: staff ? status : null });
        setBusy(false);
        if (!r.ok) return toast.error(t.has(`errors.${r.error}`) ? t(`errors.${r.error}`) : t("errors.failed"));
        setBody("");
        router.refresh();
      }}
    >
      <Label htmlFor="req-reply">{t("reply")}</Label>
      <Textarea id="req-reply" value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={4000} data-testid="request-reply-body" />
      <div className="flex flex-wrap items-center gap-2">
        {staff && (
          <label className="flex items-center gap-2 text-sm">
            {t("setStatus")}
            <NativeSelect className="h-9 w-auto" value={status} onChange={(e) => setStatus(e.target.value)} data-testid="request-status">
              {["IN_PROGRESS", "WAITING_STUDENT", "RESOLVED"].map((s) => (
                <option key={s} value={s}>{t(`statuses.${s}`)}</option>
              ))}
            </NativeSelect>
          </label>
        )}
        <Button type="submit" disabled={busy || (!body.trim() && !staff)} data-testid="request-reply-send">
          {busy && <Loader2 className="animate-spin" />}
          {t("sendReply")}
        </Button>
      </div>
    </form>
  );
}
