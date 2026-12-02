"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Send, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createTelegramLinkAction, devConfirmTelegramAction, disconnectTelegramAction } from "@/server/telegram/actions";

type Code = { code: string; link: string | null; mode: string };

/** Connect Telegram with a one-time code and a t.me deep link; disconnect. */
export function TelegramSettings({ connected }: { connected: boolean }) {
  const t = useTranslations("profile.telegram");
  const router = useRouter();
  const [code, setCode] = useState<Code | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-col gap-2 border-t pt-6" data-testid="telegram-settings" data-connected={connected}>
      <p className="text-sm font-medium">{t("title")}</p>
      {connected ? (
        <>
          <p className="text-sm text-status-green" data-testid="telegram-connected">{t("connected")}</p>
          <Button
            variant="outline"
            className="w-fit"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await disconnectTelegramAction();
                setCode(null);
                toast.success(t("disconnected"));
                router.refresh();
              })
            }
          >
            <Unlink />{t("disconnect")}
          </Button>
        </>
      ) : code ? (
        <div className="flex flex-col gap-3 rounded-md border p-3 text-sm">
          {code.link ? (
            <>
              <p>{t("openBot")}</p>
              <Button asChild className="w-fit">
                <a href={code.link} target="_blank" rel="noreferrer" data-testid="telegram-deeplink"><Send />{t("openButton")}</a>
              </Button>
            </>
          ) : (
            <p>{t("devMode")}</p>
          )}
          <p className="text-muted-foreground">
            {t("codeHint")} <code className="rounded bg-muted px-1.5 py-0.5 font-mono" data-testid="telegram-code">/start {code.code}</code>
          </p>
          <div className="flex flex-wrap gap-2">
            {code.mode === "dev" && (
              <Button
                variant="secondary"
                disabled={pending}
                data-testid="telegram-dev-confirm"
                onClick={() =>
                  start(async () => {
                    const r = await devConfirmTelegramAction(code.code);
                    if (!r.ok) return void toast.error(t("failed"));
                    toast.success(t("connected"));
                    router.refresh();
                  })
                }
              >
                {t("devConfirm")}
              </Button>
            )}
            <Button variant="outline" onClick={() => router.refresh()}>{t("done")}</Button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("body")}</p>
          <Button
            variant="outline"
            className="w-fit"
            disabled={pending}
            data-testid="telegram-connect"
            onClick={() =>
              start(async () => {
                const r = await createTelegramLinkAction();
                if (!r.ok) return void toast.error(t("failed"));
                setCode(r);
              })
            }
          >
            <Send />{t("connect")}
          </Button>
        </>
      )}
    </div>
  );
}
