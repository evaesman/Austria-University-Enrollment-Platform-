"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  addSlotsAction,
  deleteSlotAction,
  inviteStaffAction,
  setFlagAction,
  setStaffActiveAction,
  setUserRoleAction,
  updateAgentProfileAction,
  updateConfigAction,
  updatePackageAction,
} from "@/server/admin/actions";

type Result = { ok: true; count?: number } | { ok: false; error: string };

/** Run an admin action: toast the outcome, refresh the page on success. */
function useAdminAction() {
  const t = useTranslations("admin");
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const run = async (fn: () => Promise<Result>, success?: (r: { count?: number }) => string) => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (!r.ok) {
      toast.error(t.has(`errors.${r.error}`) ? t(`errors.${r.error}`) : t("errors.unknown"));
      return false;
    }
    toast.success(success ? success(r) : t("saved"));
    router.refresh();
    return true;
  };
  return { busy, run, t };
}

const STAFF_ROLES = ["AGENT", "SENIOR_AGENT", "RULES_OWNER", "ADMIN"] as const;
const LOCALES = ["ru", "uk", "en", "de"] as const;

// ───────────────────────────── Users ─────────────────────────────

export function RoleSelect({ userId, role, disabled }: { userId: string; role: string; disabled?: boolean }) {
  const { busy, run } = useAdminAction();
  const tr = useTranslations("office.roles");
  return (
    <NativeSelect
      className="h-8 w-auto text-sm"
      value={role}
      disabled={busy || disabled}
      aria-label={tr(role)}
      data-testid="role-select"
      onChange={(e) => run(() => setUserRoleAction({ userId, role: e.target.value }))}
    >
      {STAFF_ROLES.map((r) => (
        <option key={r} value={r}>{tr(r)}</option>
      ))}
    </NativeSelect>
  );
}

export function ActiveToggle({ userId, active }: { userId: string; active: boolean }) {
  const { busy, run, t } = useAdminAction();
  return (
    <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => setStaffActiveAction({ userId, active: !active }))} data-testid="active-toggle">
      {active ? t("users.deactivate") : t("users.reactivate")}
    </Button>
  );
}

export function InviteStaff() {
  const { busy, run, t } = useAdminAction();
  const tr = useTranslations("office.roles");
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ email: "", name: "", role: "AGENT", locale: "en" });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" data-testid="invite-staff"><UserPlus />{t("users.invite")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("users.inviteTitle")}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => inviteStaffAction(form), () => t("users.invitedToast", { email: form.email }))) {
              setOpen(false);
              setForm({ email: "", name: "", role: "AGENT", locale: "en" });
            }
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="inv-name">{t("users.name")}</Label>
            <Input id="inv-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required data-testid="invite-name" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="inv-email">{t("users.email")}</Label>
            <Input id="inv-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required data-testid="invite-email" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-role">{t("users.role")}</Label>
              <NativeSelect id="inv-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} data-testid="invite-role">
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>{tr(r)}</option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-locale">{t("users.language")}</Label>
              <NativeSelect id="inv-locale" value={form.locale} onChange={(e) => setForm({ ...form, locale: e.target.value })}>
                {LOCALES.map((l) => (
                  <option key={l} value={l}>{l.toUpperCase()}</option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t("users.inviteHelp")}</p>
          <DialogFooter>
            <Button type="submit" disabled={busy} data-testid="invite-submit">{t("users.sendInvite")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ───────────────────────────── Packages ─────────────────────────────

export function PackageForm({ id, priceCents, part1Percent, active }: { id: string; priceCents: number; part1Percent: number; active: boolean }) {
  const { busy, run, t } = useAdminAction();
  const [price, setPrice] = React.useState(String(priceCents / 100));
  const [pct, setPct] = React.useState(String(part1Percent));
  const [on, setOn] = React.useState(active);
  const dirty = Number(price) * 100 !== priceCents || Number(pct) !== part1Percent || on !== active;
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      data-testid="package-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updatePackageAction({ id, priceEur: Number(price), part1Percent: Number(pct), active: on }));
      }}
    >
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("packages.price")}
        <Input className="h-9 w-28" type="number" min={0} step="1" value={price} onChange={(e) => setPrice(e.target.value)} data-testid="package-price" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("packages.part1")}
        <Input className="h-9 w-20" type="number" min={0} max={100} step="5" value={pct} onChange={(e) => setPct(e.target.value)} />
      </label>
      <label className="flex h-9 items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={on} onChange={(e) => setOn(e.target.checked)} />
        {t("packages.active")}
      </label>
      <Button type="submit" size="sm" variant="outline" disabled={busy || !dirty} data-testid="package-save">{t("save")}</Button>
    </form>
  );
}

// ───────────────────────────── Flags ─────────────────────────────

export function FlagToggle({ flagKey, enabled }: { flagKey: string; enabled: boolean }) {
  const { busy, run, t } = useAdminAction();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={flagKey}
      disabled={busy}
      data-testid={`flag-${flagKey}`}
      onClick={() => run(() => setFlagAction({ key: flagKey, enabled: !enabled }), () => (enabled ? t("flags.off", { key: flagKey }) : t("flags.on", { key: flagKey })))}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${enabled ? "bg-primary" : "bg-muted-foreground/30"}`}
    >
      <span className={`inline-block size-5 rounded-full bg-card shadow transition-transform ${enabled ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );
}

// ───────────────────────────── Config ─────────────────────────────

export function ConfigForm({
  configKey,
  value,
  sourceUrl,
  validFrom,
  note,
  verify,
  kind,
}: {
  configKey: string;
  value: string;
  sourceUrl: string;
  validFrom: string;
  note: string;
  verify: boolean;
  kind: "number" | "boolean" | "text";
}) {
  const { busy, run, t } = useAdminAction();
  const [f, setF] = React.useState({ value, sourceUrl, validFrom, note, verify });
  const dirty = JSON.stringify(f) !== JSON.stringify({ value, sourceUrl, validFrom, note, verify });
  const save = (markChecked: boolean) => run(() => updateConfigAction({ key: configKey, ...f, markChecked }), () => (markChecked && !dirty ? t("config.checked") : t("saved")));
  return (
    <form
      className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_9rem]"
      data-testid="config-form"
      data-key={configKey}
      onSubmit={(e) => {
        e.preventDefault();
        save(false);
      }}
    >
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("config.value")}
        {kind === "boolean" ? (
          <NativeSelect className="h-9" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} data-testid="config-value">
            <option value="true">true</option>
            <option value="false">false</option>
          </NativeSelect>
        ) : (
          <Input className="h-9" inputMode={kind === "number" ? "decimal" : undefined} value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} data-testid="config-value" />
        )}
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("config.source")}
        <Input className="h-9" type="url" placeholder="https://" value={f.sourceUrl} onChange={(e) => setF({ ...f, sourceUrl: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("config.validFrom")}
        <Input className="h-9" type="date" value={f.validFrom} onChange={(e) => setF({ ...f, validFrom: e.target.value })} required />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground sm:col-span-2">
        {t("config.note")}
        <Textarea rows={1} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </label>
      <div className="flex flex-col justify-end gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={f.verify} onChange={(e) => setF({ ...f, verify: e.target.checked })} />
          {t("config.verify")}
        </label>
      </div>
      <div className="flex flex-wrap gap-2 sm:col-span-3">
        <Button type="submit" size="sm" variant="outline" disabled={busy || !dirty} data-testid="config-save">{t("save")}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => save(true)} data-testid="config-checked">{t("config.markChecked")}</Button>
      </div>
    </form>
  );
}

// ───────────────────────────── Agents ─────────────────────────────

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export function AgentProfileForm({ agentId, languages, days, start, end, typicalReplyMins }: { agentId: string; languages: string[]; days: number[]; start: string; end: string; typicalReplyMins: number }) {
  const { busy, run, t } = useAdminAction();
  const [f, setF] = React.useState({ languages, days, start, end, typicalReplyMins: String(typicalReplyMins) });
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <form
      className="flex flex-col gap-3"
      data-testid="agent-profile-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateAgentProfileAction({ agentId, languages: f.languages, days: f.days, start: f.start, end: f.end, typicalReplyMins: Number(f.typicalReplyMins) }));
      }}
    >
      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="mb-1 text-xs text-muted-foreground">{t("agents.days")}</legend>
        {DAYS.map((d) => (
          <label key={d} className="flex items-center gap-1 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={f.days.includes(d)} onChange={() => setF({ ...f, days: toggle(f.days, d) })} />
            {t(`agents.dayNames.${d}`)}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("agents.start")}
          <Input className="h-9 w-28" type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("agents.end")}
          <Input className="h-9 w-28" type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("agents.replyMins")}
          <Input className="h-9 w-24" type="number" min={5} value={f.typicalReplyMins} onChange={(e) => setF({ ...f, typicalReplyMins: e.target.value })} />
        </label>
      </div>
      <fieldset className="flex flex-wrap items-center gap-3">
        <legend className="mb-1 text-xs text-muted-foreground">{t("agents.languages")}</legend>
        {LOCALES.map((l) => (
          <label key={l} className="flex items-center gap-1 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={f.languages.includes(l)} onChange={() => setF({ ...f, languages: toggle(f.languages, l) })} />
            {l.toUpperCase()}
          </label>
        ))}
      </fieldset>
      <div>
        <Button type="submit" size="sm" variant="outline" disabled={busy}>{t("save")}</Button>
      </div>
    </form>
  );
}

export function AddSlotsForm({ agentId }: { agentId: string }) {
  const { busy, run, t } = useAdminAction();
  const [f, setF] = React.useState({ day: "", from: "09:00", to: "12:00", minutes: "15" });
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      data-testid="add-slots-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addSlotsAction({ agentId, day: f.day, from: f.from, to: f.to, minutes: Number(f.minutes) }), (r) => t("agents.slotsAdded", { count: r.count ?? 0 }));
      }}
    >
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("agents.day")}
        <Input className="h-9 w-auto" type="date" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} required data-testid="slot-day" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("agents.from")}
        <Input className="h-9 w-28" type="time" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("agents.to")}
        <Input className="h-9 w-28" type="time" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("agents.length")}
        <NativeSelect className="h-9 w-auto" value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })}>
          {["15", "30", "45", "60"].map((m) => (
            <option key={m} value={m}>{t("agents.minutes", { n: Number(m) })}</option>
          ))}
        </NativeSelect>
      </label>
      <Button type="submit" size="sm" variant="outline" disabled={busy || !f.day} data-testid="add-slots"><Plus />{t("agents.addSlots")}</Button>
    </form>
  );
}

export function DeleteSlotButton({ slotId, label }: { slotId: string; label: string }) {
  const { busy, run } = useAdminAction();
  return (
    <button type="button" className="rounded p-0.5 text-muted-foreground hover:text-status-red" aria-label={label} disabled={busy} onClick={() => run(() => deleteSlotAction(slotId))} data-testid="delete-slot">
      <Trash2 className="size-3.5" />
    </button>
  );
}
