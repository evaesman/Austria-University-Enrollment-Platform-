"use client";
import * as React from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Bookmark, Search, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { assignCasesAction, deleteViewAction, saveViewAction } from "@/server/cases/actions";
import { cn } from "@/lib/utils";
import { Link } from "@/i18n/navigation";

type Option = { value: string; label: string };

/** Filter and sort bar of the case queue. Every change is written to the URL (shareable, saveable). */
export function QueueFilters({
  stages,
  modes,
  agents,
  sorts,
}: {
  stages: Option[];
  modes: Option[];
  agents: Option[] | null;
  sorts: Option[];
}) {
  const t = useTranslations("cases.queue");
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = React.useState(sp.get("q") ?? "");

  const set = React.useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      next.delete("view");
      router.push(`${pathname}${next.size ? `?${next}` : ""}`);
    },
    [router, pathname, sp],
  );

  const select = (key: string, label: string, options: Option[], all: string) => (
    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
      {label}
      <NativeSelect className="h-9 w-auto min-w-32" value={sp.get(key) ?? ""} onChange={(e) => set({ [key]: e.target.value || null })} data-testid={`queue-${key}`}>
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </NativeSelect>
    </label>
  );
  const toggle = (key: string, label: string) => {
    const on = sp.get(key) === "1";
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => set({ [key]: on ? null : "1" })}
        className={cn("h-9 rounded-full border px-3 text-sm", on ? "border-primary bg-accent text-accent-foreground" : "hover:bg-muted")}
        data-testid={`queue-${key}`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="mb-4 flex flex-wrap items-end gap-3">
      <form
        className="flex flex-col gap-1 text-xs text-muted-foreground"
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: q.trim() || null });
        }}
      >
        <label htmlFor="queue-search">{t("search")}</label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input id="queue-search" className="h-9 w-56 pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPlaceholder")} data-testid="queue-search" />
        </div>
      </form>
      {select("track", t("track"), [{ value: "A", label: "A" }, { value: "B", label: "B" }], t("all"))}
      {select("stage", t("stage"), stages, t("all"))}
      {select("mode", t("mode"), modes, t("all"))}
      {agents && select("agent", t("agent"), agents, t("allAgents"))}
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("sort")}
        <NativeSelect className="h-9 w-auto" value={sp.get("sort") ?? "risk"} onChange={(e) => set({ sort: e.target.value === "risk" ? null : e.target.value })} data-testid="queue-sort">
          {sorts.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </NativeSelect>
      </label>
      {toggle("review", t("needsReview"))}
      {toggle("exceptions", t("exceptionsOnly"))}
    </div>
  );
}

/** Saved views: chips that apply a stored filter, plus "Save this view". */
export function SavedViews({ views, current, activeId }: { views: { id: string; name: string; href: string }[]; current: Record<string, string>; activeId?: string }) {
  const t = useTranslations("cases.queue");
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const hasFilter = Object.keys(current).length > 0;

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2" data-testid="saved-views">
      <span className="text-sm text-muted-foreground">{t("views")}</span>
      {views.length === 0 && <span className="text-sm text-muted-foreground">{t("noViews")}</span>}
      {views.map((v) => (
        <span key={v.id} className={cn("inline-flex items-center rounded-full border text-sm", v.id === activeId ? "border-primary bg-accent text-accent-foreground" : "")}>
          <Link href={v.href} className="py-1 pr-1 pl-3 hover:underline" data-testid="saved-view">{v.name}</Link>
          <button
            type="button"
            className="rounded-full p-1 text-muted-foreground hover:text-foreground"
            aria-label={t("deleteView", { name: v.name })}
            onClick={async () => {
              await deleteViewAction(v.id);
              router.refresh();
            }}
          >
            <X className="size-3.5" />
          </button>
        </span>
      ))}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm" disabled={!hasFilter} title={hasFilter ? undefined : t("saveHint")} data-testid="save-view">
            <Bookmark />
            {t("saveView")}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("saveView")}</DialogTitle>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!name.trim()) return;
              setBusy(true);
              const r = await saveViewAction({ name, query: current });
              setBusy(false);
              if (!r.ok) return void toast.error(t(`errors.${r.error === "tooMany" ? "tooMany" : "unknown"}`));
              setOpen(false);
              setName("");
              router.refresh();
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="view-name">{t("viewName")}</Label>
              <Input id="view-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus data-testid="view-name" />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={busy || !name.trim()} data-testid="view-save">{t("save")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Select-all checkbox for the rows of a bulk form. */
export function SelectAll({ formId, label }: { formId: string; label: string }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      className="size-4 accent-[var(--color-primary)]"
      data-testid="select-all"
      onChange={(e) => {
        const form = document.getElementById(formId) as HTMLFormElement | null;
        form?.querySelectorAll<HTMLInputElement>('input[name="caseId"]').forEach((i) => (i.checked = e.target.checked));
        form?.dispatchEvent(new Event("change", { bubbles: true }));
      }}
    />
  );
}

/** Bulk assign (senior agents and admins). Rows are checkboxes in the form `formId`. */
export function BulkAssign({ formId, agents }: { formId: string; agents: Option[] }) {
  const t = useTranslations("cases.queue");
  const router = useRouter();
  const [count, setCount] = React.useState(0);
  const [agent, setAgent] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    const form = document.getElementById(formId);
    if (!form) return;
    const update = () => setCount(form.querySelectorAll('input[name="caseId"]:checked').length);
    form.addEventListener("change", update);
    update();
    return () => form.removeEventListener("change", update);
  }, [formId]);

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="bulk-assign">
      <span className="text-sm text-muted-foreground" data-testid="selected-count">{t("selected", { count })}</span>
      <NativeSelect className="h-9 w-auto" value={agent} onChange={(e) => setAgent(e.target.value)} aria-label={t("assignTo")} data-testid="bulk-agent">
        <option value="">{t("assignTo")}</option>
        <option value="none">{t("unassign")}</option>
        {agents.map((a) => (
          <option key={a.value} value={a.value}>{a.label}</option>
        ))}
      </NativeSelect>
      <Button
        size="sm"
        variant="outline"
        disabled={busy || !count || !agent}
        data-testid="bulk-assign-submit"
        onClick={async () => {
          const form = document.getElementById(formId) as HTMLFormElement;
          const caseIds = new FormData(form).getAll("caseId").map(String);
          setBusy(true);
          const r = await assignCasesAction({ caseIds, agentId: agent === "none" ? null : agent });
          setBusy(false);
          if (!r.ok) return void toast.error(t("errors.unknown"));
          toast.success(t("assigned", { count: r.changed ?? 0 }));
          form.reset();
          setCount(0);
          router.refresh();
        }}
      >
        <UserPlus />
        {t("assign")}
      </Button>
    </div>
  );
}
