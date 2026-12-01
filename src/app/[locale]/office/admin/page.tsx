import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/app/states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/session";
import { cn, formatEur, tr } from "@/lib/utils";
import { parseWorkingHours } from "@/lib/working-hours";
import { listAgentsWithAvailability, listConfig, listFlags, listPackages, listUsers } from "@/server/admin/service";
import {
  ActiveToggle,
  AddSlotsForm,
  AgentProfileForm,
  ConfigForm,
  DeleteSlotButton,
  FlagToggle,
  InviteStaff,
  PackageForm,
  RoleSelect,
} from "@/components/admin/admin-forms";

const TABS = ["users", "packages", "flags", "agents", "config"] as const;
type Tab = (typeof TABS)[number];

// TODO(mvp): edit package names/features and change a case's package from the office. See TODO.md.
export default async function AdminPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const admin = await requireUser(["ADMIN"]);
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "users";
  const t = await getTranslations("admin");

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <nav aria-label={t("tabsLabel")} className="mb-6 flex gap-1 overflow-x-auto rounded-md bg-muted p-1">
        {TABS.map((k) => (
          <Link
            key={k}
            href={`/office/admin?tab=${k}`}
            aria-current={tab === k ? "page" : undefined}
            className={cn("whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium", tab === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            {t(`tabs.${k}`)}
          </Link>
        ))}
      </nav>
      {tab === "users" && <Users adminId={admin.id} />}
      {tab === "packages" && <Packages locale={locale} />}
      {tab === "flags" && <Flags />}
      {tab === "agents" && <Agents />}
      {tab === "config" && <Config />}
    </>
  );
}

async function Users({ adminId }: { adminId: string }) {
  const t = await getTranslations("admin.users");
  const tr = await getTranslations("office.roles");
  const format = await getFormatter();
  const now = new Date();
  const users = await listUsers();
  const staff = users.filter((u) => u.role !== "STUDENT");
  const students = users.filter((u) => u.role === "STUDENT");
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-base">{t("staff", { count: staff.length })}</CardTitle>
          <InviteStaff />
        </CardHeader>
        <Table>
          <THead>
            <TR>
              <TH>{t("name")}</TH>
              <TH>{t("role")}</TH>
              <TH>{t("cases")}</TH>
              <TH>{t("lastSeen")}</TH>
              <TH>{t("status")}</TH>
              <TH><span className="sr-only">{t("actions")}</span></TH>
            </TR>
          </THead>
          <TBody>
            {staff.map((u) => (
              <TR key={u.id} data-testid="staff-row" data-email={u.email}>
                <TD>
                  <span className="font-medium">{u.name || "—"}</span>
                  <span className="block text-xs text-muted-foreground">{u.email}</span>
                </TD>
                <TD>{u.id === adminId ? tr(u.role) : <RoleSelect userId={u.id} role={u.role} disabled={!!u.deletedAt} />}</TD>
                <TD className="tabular-nums">{u._count.assignedCases || "—"}</TD>
                <TD className="whitespace-nowrap text-muted-foreground">{u.lastSeenAt ? format.relativeTime(u.lastSeenAt, now) : "—"}</TD>
                <TD>
                  {u.deletedAt ? <Badge variant="grey">{t("inactive")}</Badge> : !u.passwordHash ? <Badge variant="amber">{t("invited")}</Badge> : <Badge variant="green">{t("active")}</Badge>}
                </TD>
                <TD className="text-right">{u.id !== adminId && <ActiveToggle userId={u.id} active={!u.deletedAt} />}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("students", { count: students.length })}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("studentsHelp")}</p>
        </CardHeader>
        <Table>
          <THead>
            <TR>
              <TH>{t("name")}</TH>
              <TH>{t("language")}</TH>
              <TH>{t("joined")}</TH>
              <TH>{t("status")}</TH>
            </TR>
          </THead>
          <TBody>
            {students.map((u) => (
              <TR key={u.id}>
                <TD>
                  <span className="font-medium">{u.name || "—"}</span>
                  <span className="block text-xs text-muted-foreground">{u.email}</span>
                </TD>
                <TD>{u.locale.toUpperCase()}</TD>
                <TD className="whitespace-nowrap text-muted-foreground">{format.dateTime(u.createdAt, { dateStyle: "medium" })}</TD>
                <TD>{u.deletedAt ? <Badge variant="grey">{t("deleted")}</Badge> : <Badge variant="green">{t("active")}</Badge>}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}

async function Packages({ locale }: { locale: string }) {
  const t = await getTranslations("admin.packages");
  const packages = await listPackages();
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("help")}</p>
      {(["A", "B"] as const).map((track) => (
        <Card key={track}>
          <CardHeader><CardTitle className="text-base">{t(track === "A" ? "trackA" : "trackB")}</CardTitle></CardHeader>
          <CardContent className="flex flex-col divide-y pt-0">
            {packages.filter((p) => p.track === track).map((p) => (
              <div key={p.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 lg:flex-row lg:items-end lg:justify-between" data-testid="package-row" data-tier={`${p.track}-${p.tier}`}>
                <div>
                  <p className="font-medium">
                    {tr(p.name, locale)} <span className="text-xs text-muted-foreground">{p.tier}</span>
                    {!p.active && <Badge variant="grey" className="ml-2">{t("inactive")}</Badge>}
                  </p>
                  <p className="text-sm text-muted-foreground" data-testid="package-current">
                    {t("current", { price: formatEur(p.priceCents, locale), pct: p.part1Percent, orders: p._count.orders })}
                  </p>
                </div>
                <PackageForm id={p.id} priceCents={p.priceCents} part1Percent={p.part1Percent} active={p.active} />
              </div>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

async function Flags() {
  const t = await getTranslations("admin.flags");
  const flags = await listFlags();
  return (
    <Card>
      <ul className="divide-y">
        {flags.map((f) => {
          const note = (f.payload as { note?: string } | null)?.note;
          return (
            <li key={f.id} className="flex items-start justify-between gap-4 p-4">
              <div>
                <p className="font-mono text-sm font-medium">{f.key}</p>
                <p className="text-sm text-muted-foreground">{t.has(`descriptions.${f.key.replace(/\./g, "_")}`) ? t(`descriptions.${f.key.replace(/\./g, "_")}`) : note ?? ""}</p>
              </div>
              <FlagToggle flagKey={f.key} enabled={f.enabled} />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

async function Agents() {
  const t = await getTranslations("admin.agents");
  const format = await getFormatter();
  const agents = await listAgentsWithAvailability();
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("help")}</p>
      {agents.map((a) => {
        const hours = parseWorkingHours(a.agentProfile?.workingHours);
        const free = a.availability.filter((s) => !s.bookings.length).length;
        return (
          <Card key={a.id} data-testid="agent-card" data-agent={a.name}>
            <CardHeader>
              <CardTitle className="text-base">{a.name}</CardTitle>
              <p className="text-sm text-muted-foreground">{t("slotSummary", { total: a.availability.length, free })}</p>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              <AgentProfileForm agentId={a.id} languages={a.agentProfile?.languages ?? []} days={hours.days} start={hours.start} end={hours.end} typicalReplyMins={a.agentProfile?.typicalReplyMins ?? 240} />
              <div className="flex flex-col gap-3 border-t pt-4">
                <p className="text-sm font-medium">{t("slots")}</p>
                <AddSlotsForm agentId={a.id} />
                {a.availability.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("noSlots")}</p>
                ) : (
                  <details>
                    <summary className="cursor-pointer text-sm text-muted-foreground">{t("showSlots", { count: a.availability.length })}</summary>
                    <ul className="mt-2 flex flex-wrap gap-1.5" data-testid="slot-list">
                      {a.availability.map((s) => {
                        const label = format.dateTime(s.startsAt, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Vienna" });
                        return (
                          <li key={s.id} className={cn("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs", s.bookings.length && "border-primary bg-accent")} data-testid="slot">
                            {label}
                            {s.bookings.length ? <span className="font-medium">{t("booked")}</span> : <DeleteSlotButton slotId={s.id} label={t("deleteSlot", { time: label })} />}
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

async function Config() {
  const t = await getTranslations("admin.config");
  const format = await getFormatter();
  const rows = await listConfig();
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("help")}</p>
      {rows.map((c) => {
        const kind = typeof c.value === "number" ? "number" : typeof c.value === "boolean" ? "boolean" : "text";
        return (
          <Card key={c.id}>
            <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2 space-y-0">
              <CardTitle className="font-mono text-sm">{c.key}</CardTitle>
              <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {c.verify && <Badge variant="amber">{t("verifyBadge")}</Badge>}
                <span data-testid="config-last-checked">{t("lastChecked", { date: format.dateTime(c.lastCheckedAt, { dateStyle: "medium" }) })}</span>
                {c.sourceUrl && (
                  <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                    <ExternalLink className="size-3" aria-hidden />{t("openSource")}
                  </a>
                )}
              </span>
            </CardHeader>
            <CardContent>
              <ConfigForm configKey={c.key} value={String(c.value)} sourceUrl={c.sourceUrl ?? ""} validFrom={day(c.validFrom)} note={c.note ?? ""} verify={c.verify} kind={kind} />
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
