"use client";
import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { requestPasswordResetAction, resetPasswordAction } from "@/server/auth/actions";
import { Link } from "@/i18n/navigation";

export function ResetRequestForm() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [state, action, pending] = useActionState(requestPasswordResetAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <FormField id="email" label={t("email")}>
        <Input name="email" type="email" autoComplete="email" required />
      </FormField>
      {state?.error && <p role="alert" className="text-sm text-destructive">{t.has(state.error) ? t(state.error) : t("invalidForm")}</p>}
      {state?.ok && <p role="status" className="text-sm text-status-green">{t("resetSent")}</p>}
      <Button type="submit" disabled={pending}>{t("resetSend")}</Button>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations("auth");
  const tc = useTranslations("common");
  const [state, action, pending] = useActionState(resetPasswordAction, undefined);
  if (state?.ok)
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-sm text-status-green">{t("resetDone")}</p>
        <Button asChild><Link href="/sign-in">{tc("signIn")}</Link></Button>
      </div>
    );
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <FormField id="password" label={t("newPassword")} hint={t("passwordHint")}>
        <Input name="password" type="password" autoComplete="new-password" required minLength={10} />
      </FormField>
      {state?.error && <p role="alert" className="text-sm text-destructive">{t.has(state.error) ? t(state.error) : t("invalidForm")}</p>}
      <Button type="submit" disabled={pending}>{t("setPassword")}</Button>
    </form>
  );
}
