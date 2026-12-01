"use client";
import { useActionState, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { signUpAction } from "@/server/auth/actions";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type Pkg = { id: string; track: "A" | "B"; tier: string; name: string; price: string };

export function SignUpForm({ packages, initialTrack, initialPackageId }: { packages: Pkg[]; initialTrack: "A" | "B"; initialPackageId?: string }) {
  const t = useTranslations("auth");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [track, setTrack] = useState<"A" | "B">(initialTrack);
  const [pkgId, setPkgId] = useState<string | undefined>(initialPackageId);
  const [state, action, pending] = useActionState(signUpAction, undefined);
  const trackPkgs = packages.filter((p) => p.track === track);
  const selected = trackPkgs.find((p) => p.id === pkgId) ? pkgId : trackPkgs[0]?.id;

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="locale" value={locale} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t("track")}</legend>
        {(["A", "B"] as const).map((tr) => (
          <label key={tr} className={cn("flex cursor-pointer items-start gap-3 rounded-md border p-3", track === tr && "border-primary bg-accent")}>
            <input type="radio" name="track" value={tr} checked={track === tr} onChange={() => setTrack(tr)} className="mt-1" data-testid={`signup-track-${tr}`} />
            <span className="text-sm">{t(tr === "A" ? "trackA" : "trackB")}</span>
          </label>
        ))}
      </fieldset>
      {trackPkgs.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{t("package")}</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {trackPkgs.map((p) => (
              <label key={p.id} className={cn("flex cursor-pointer flex-col gap-1 rounded-md border p-3 text-sm", selected === p.id && "border-primary bg-accent")}>
                <span className="flex items-center gap-2">
                  <input type="radio" name="packageId" value={p.id} checked={selected === p.id} onChange={() => setPkgId(p.id)} data-testid={`signup-package-${p.tier}`} />
                  <span className="font-medium">{p.name}</span>
                </span>
                <span className="text-muted-foreground">{p.price}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <FormField id="name" label={t("name")}>
        <Input name="name" autoComplete="name" required minLength={2} />
      </FormField>
      <FormField id="email" label={t("email")}>
        <Input name="email" type="email" autoComplete="email" required />
      </FormField>
      <FormField id="password" label={t("password")} hint={t("passwordHint")}>
        <Input name="password" type="password" autoComplete="new-password" required minLength={10} />
      </FormField>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="acceptTerms" className="mt-1 size-4" data-testid="signup-accept" />
        <span>
          {t.rich("acceptTerms", {
            terms: (c) => <Link href="/terms" className="text-primary underline" target="_blank">{c}</Link>,
            privacy: (c) => <Link href="/privacy" className="text-primary underline" target="_blank">{c}</Link>,
          })}
        </span>
      </label>
      {state?.error && <p role="alert" className="text-sm text-destructive" data-testid="signup-error">{t.has(state.error) ? t(state.error) : t("invalidForm")}</p>}
      <Button type="submit" disabled={pending} data-testid="signup-submit">
        {pending ? tc("loading") : tc("signUp")}
      </Button>
    </form>
  );
}
