"use client";
import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { magicLinkAction, signInAction } from "@/server/auth/actions";
import { Link } from "@/i18n/navigation";

export function SignInForms({ callbackUrl, initialError }: { callbackUrl?: string; initialError?: string }) {
  const t = useTranslations("auth");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [state, action, pending] = useActionState(signInAction, initialError ? { error: initialError } : undefined);
  const [mState, mAction, mPending] = useActionState(magicLinkAction, undefined);
  return (
    <div className="flex flex-col gap-6">
      <form action={action} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="callbackUrl" value={callbackUrl ?? ""} />
        <FormField id="email" label={t("email")}>
          <Input name="email" type="email" autoComplete="email" required />
        </FormField>
        <FormField id="password" label={t("password")}>
          <Input name="password" type="password" autoComplete="current-password" required />
        </FormField>
        {state?.error && (
          <p role="alert" className="text-sm text-destructive" data-testid="signin-error">
            {t.has(state.error) ? t(state.error) : t("invalidCredentials")}
          </p>
        )}
        <Button type="submit" disabled={pending} data-testid="signin-submit">
          {pending ? tc("loading") : tc("signIn")}
        </Button>
        <Link href="/reset-password" className="text-sm text-primary hover:underline">
          {t("forgotPassword")}
        </Link>
      </form>
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {t("orMagicLink")}
        <span className="h-px flex-1 bg-border" />
      </div>
      <form action={mAction} className="flex flex-col gap-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="callbackUrl" value={callbackUrl ?? ""} />
        <FormField id="magic-email" label={t("email")}>
          <Input name="email" type="email" autoComplete="email" required />
        </FormField>
        {mState?.error && <p role="alert" className="text-sm text-destructive">{t(mState.error)}</p>}
        {mState?.ok && <p role="status" className="text-sm text-status-green">{t("verifyBody")}</p>}
        <Button type="submit" variant="outline" disabled={mPending}>
          {t("sendMagicLink")}
        </Button>
      </form>
    </div>
  );
}
