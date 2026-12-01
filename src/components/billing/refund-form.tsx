"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { refundAction } from "@/server/payments/actions";

/** Senior agents record a refund answering a REFUND request: the money goes back through the provider, a credit note is issued. */
export function RefundForm({ payments }: { payments: { id: string; label: string; amountCents: number }[] }) {
  const t = useTranslations("billing.refund");
  const router = useRouter();
  const [chosen, setPaymentId] = React.useState(payments[0]!.id);
  // After a full refund the chosen payment drops out of the list: fall back to the first one.
  const selected = payments.find((p) => p.id === chosen) ?? payments[0]!;
  const paymentId = selected.id;
  const max = selected.amountCents / 100;
  const [amount, setAmount] = React.useState(String(max));
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  return (
    <form
      className="flex flex-col gap-3"
      data-testid="refund-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await refundAction({ paymentId, amountEur: Number(amount), reason });
        setBusy(false);
        if (!r.ok) return void toast.error(t(r.error === "badAmount" ? "badAmount" : "failed"));
        toast.success(t("done"));
        setReason("");
        router.refresh();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="refund-payment">{t("payment")}</Label>
        <NativeSelect id="refund-payment" value={paymentId} onChange={(e) => { setPaymentId(e.target.value); setAmount(String(payments.find((p) => p.id === e.target.value)!.amountCents / 100)); }}>
          {payments.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="refund-amount">{t("amount")}</Label>
        <Input id="refund-amount" type="number" step="0.01" min="0.01" max={max} value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="refund-amount" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="refund-reason">{t("reason")}</Label>
        <Input id="refund-reason" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} maxLength={200} data-testid="refund-reason" />
      </div>
      <p className="text-xs text-muted-foreground">{t("hint")}</p>
      <Button type="submit" variant="outline" disabled={busy} data-testid="refund-submit">
        {busy && <Loader2 className="animate-spin" />}
        {t("submit")}
      </Button>
    </form>
  );
}
