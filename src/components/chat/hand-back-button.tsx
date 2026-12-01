"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { handBackAction } from "@/server/chat/actions";

/** Hand an escalated chat back to the AI (exception queue). */
export function HandBackButton({ conversationId }: { conversationId: string }) {
  const t = useTranslations("chat");
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={busy}
      data-testid="hand-back"
      onClick={async () => {
        setBusy(true);
        const r = await handBackAction(conversationId);
        setBusy(false);
        if (!r.ok) return void toast.error(t("errors.forbidden"));
        router.refresh();
      }}
    >
      <Undo2 />
      {t("handBack")}
    </Button>
  );
}
