"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { changePassword } from "@/server/profile/actions";

export function AccountSettings({ extra }: { extra?: React.ReactNode }) {
  const t = useTranslations("profile");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("account")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">{t("language")}</p>
          <LocaleSwitcher persist />
        </div>
        <form
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await changePassword({ current, next });
              if (r.ok) {
                toast.success(t("passwordChanged"));
                setCurrent("");
                setNext("");
              } else toast.error(t(r.error));
            });
          }}
        >
          <FormField id="pw-current" label={t("currentPassword")}>
            <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </FormField>
          <FormField id="pw-next" label={t("newPassword")}>
            <Input type="password" autoComplete="new-password" minLength={10} value={next} onChange={(e) => setNext(e.target.value)} />
          </FormField>
          <Button type="submit" variant="outline" disabled={pending || !current || next.length < 10}>{t("changePassword")}</Button>
        </form>
        {extra}
      </CardContent>
    </Card>
  );
}
