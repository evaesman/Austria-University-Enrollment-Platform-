"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { Bot, Check, CheckCheck, ExternalLink, FileText, Info, Lock } from "lucide-react";
import { Markdown } from "@/components/app/markdown";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn, initials, intlLocale } from "@/lib/utils";
import type { ChatMessage } from "@/server/chat/queries";

export type DocHref = { prefix: string; suffix?: string };

function dayKey(iso: string, tz: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export function MessageList({
  messages,
  viewer,
  hasMore,
  onLoadOlder,
  tz,
  locale,
  docHref,
}: {
  messages: ChatMessage[];
  viewer: "student" | "staff";
  hasMore: boolean;
  onLoadOlder: () => Promise<void>;
  tz: string;
  locale: string;
  docHref: DocHref;
}) {
  const t = useTranslations("chat");
  const scroller = React.useRef<HTMLDivElement>(null);
  const top = React.useRef<HTMLDivElement>(null);
  const loadingOlder = React.useRef(false);
  const stick = React.useRef(true);
  const lastId = messages.at(-1)?.id;

  // Keep the view pinned to the newest message unless the reader scrolled up.
  React.useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lastId, messages.length]);

  // Infinite scroll upwards.
  React.useEffect(() => {
    const el = top.current;
    if (!el || !hasMore) return;
    const io = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting || loadingOlder.current) return;
      loadingOlder.current = true;
      const sc = scroller.current;
      const before = sc ? sc.scrollHeight - sc.scrollTop : 0;
      stick.current = false;
      await onLoadOlder();
      requestAnimationFrame(() => {
        if (sc) sc.scrollTop = sc.scrollHeight - before;
        loadingOlder.current = false;
      });
    }, { root: scroller.current, rootMargin: "80px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, onLoadOlder]);

  const timeFmt = React.useMemo(() => new Intl.DateTimeFormat(intlLocale(locale), { timeZone: tz, hour: "2-digit", minute: "2-digit" }), [locale, tz]);
  const dayFmt = React.useMemo(() => new Intl.DateTimeFormat(intlLocale(locale), { timeZone: tz, weekday: "long", day: "numeric", month: "long" }), [locale, tz]);
  const dateFmt = React.useMemo(() => new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "UTC", dateStyle: "medium" }), [locale]);
  const mine = (m: ChatMessage) => (viewer === "student" ? m.senderType === "STUDENT" : m.senderType === "AGENT");
  const lastMine = [...messages].reverse().find((m) => mine(m) && !m.isInternal);

  return (
    <div
      ref={scroller}
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-4 sm:px-5"
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}
      data-testid="chat-messages"
      aria-live="polite"
      aria-relevant="additions"
    >
      <div ref={top} />
      {hasMore && (
        <Button variant="ghost" size="sm" className="self-center" onClick={() => onLoadOlder()}>
          {t("loadOlder")}
        </Button>
      )}
      {messages.length === 0 && <p className="m-auto max-w-sm text-center text-sm text-muted-foreground">{t(viewer === "student" ? "empty" : "emptyStaff")}</p>}
      {messages.map((m, i) => {
        const prev = messages[i - 1];
        const newDay = !prev || dayKey(prev.createdAt, tz) !== dayKey(m.createdAt, tz);
        return (
          <React.Fragment key={m.id}>
            {newDay && (
              <div className="my-1 flex items-center gap-3 text-xs text-muted-foreground" role="separator">
                <span className="h-px flex-1 bg-border" />
                <span>{dayFmt.format(new Date(m.createdAt))}</span>
                <span className="h-px flex-1 bg-border" />
              </div>
            )}
            {m.senderType === "SYSTEM" ? (
              <SystemMessage m={m} />
            ) : (
              <Bubble
                m={m}
                mine={mine(m)}
                time={timeFmt.format(new Date(m.createdAt))}
                receipt={lastMine?.id === m.id ? (m.readAt ? "read" : "sent") : null}
                docHref={docHref}
                dateFmt={dateFmt}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

function SystemMessage({ m }: { m: ChatMessage }) {
  const t = useTranslations("chat");
  const key = m.meta?.system?.key;
  let text = m.body;
  if (key && t.has(`system.${key}`)) text = t(`system.${key}`, m.meta?.system?.params ?? {});
  return (
    <div
      className={cn(
        "mx-auto flex max-w-xl flex-col gap-2 rounded-md px-3 py-2 text-sm",
        m.isInternal ? "border border-dashed border-status-amber bg-status-amber-bg/60" : "bg-muted text-muted-foreground",
      )}
      data-testid="system-message"
      data-key={key}
    >
      <p className="flex items-start gap-2">
        {m.isInternal ? <Lock className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Info className="mt-0.5 size-4 shrink-0" aria-hidden />}
        <span>{text}</span>
      </p>
      {!!m.meta?.referrals?.length && (
        <ul className="flex flex-col gap-1 pl-6" data-testid="referral-links">
          {m.meta.referrals.map((r) => (
            <li key={r.target}>
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline" data-target={r.target}>
                {t(`referral.${r.target}`)}
                <ExternalLink className="size-3" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Bubble({
  m,
  mine,
  time,
  receipt,
  docHref,
  dateFmt,
}: {
  m: ChatMessage;
  mine: boolean;
  time: string;
  receipt: "sent" | "read" | null;
  docHref: DocHref;
  dateFmt: Intl.DateTimeFormat;
}) {
  const t = useTranslations("chat");
  const ai = m.senderType === "AI";
  const name = ai ? t("assistantName") : mine ? t("you") : (m.senderName ?? "");
  return (
    <div className={cn("flex max-w-[85%] gap-2 sm:max-w-[75%]", mine ? "ml-auto flex-row-reverse" : "mr-auto")} data-testid="chat-message" data-sender={m.senderType} data-internal={m.isInternal || undefined}>
      <span
        className={cn(
          "mt-5 flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
          ai ? "bg-primary/10 text-primary" : mine ? "bg-primary text-primary-foreground" : "bg-accent text-accent-foreground",
        )}
        aria-hidden
      >
        {ai ? <Bot className="size-4" /> : initials(m.senderName || name || "?")}
      </span>
      <div className={cn("flex min-w-0 flex-col gap-1", mine && "items-end")}>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{name}</span>
          {ai && (
            <span className="rounded bg-primary px-1.5 py-px text-[10px] font-bold tracking-wide text-primary-foreground" data-testid="ai-badge">
              {t("aiBadge")}
            </span>
          )}
          {m.isInternal && (
            <span className="inline-flex items-center gap-1 rounded bg-status-amber-bg px-1.5 py-px text-[10px] font-semibold text-status-amber">
              <Lock className="size-3" aria-hidden />
              {t("internalNote")}
            </span>
          )}
          <time dateTime={m.createdAt}>{time}</time>
        </div>
        <div
          className={cn(
            "rounded-lg px-3 py-2 text-sm break-words",
            m.isInternal
              ? "border border-dashed border-status-amber bg-status-amber-bg/60"
              : mine
                ? "bg-primary text-primary-foreground [&_a]:text-primary-foreground [&_a]:underline"
                : ai
                  ? "border border-primary/30 bg-card"
                  : "bg-muted",
          )}
        >
          {m.body && <Markdown className={cn(mine && !m.isInternal && "text-primary-foreground [&_*]:text-primary-foreground")}>{m.body}</Markdown>}
          {m.attachments.length > 0 && (
            <ul className={cn("flex flex-col gap-1.5", m.body && "mt-2")}>
              {m.attachments.map((a) => (
                <li key={a.versionId}>
                  <Link
                    href={`${docHref.prefix}${a.documentId}${docHref.suffix ?? ""}`}
                    className="flex items-center gap-2 rounded-md border bg-card px-2.5 py-2 text-foreground hover:bg-muted"
                    data-testid="chat-attachment"
                  >
                    <FileText className="size-4 shrink-0 text-primary" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm">{a.fileName}</span>
                    <span className="text-xs text-muted-foreground">{t("openInVault")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        {!!m.meta?.sources?.length && (
          <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground" data-testid="message-sources">
            {m.meta.sources.map((s) => (
              <li key={s.id}>
                {t("basedOn", { label: s.label })}
                {s.checkedAt ? ` (${t("checked", { date: dateFmt.format(new Date(s.checkedAt)) })})` : ""}
              </li>
            ))}
          </ul>
        )}
        {typeof m.meta?.confidence === "number" && <span className="text-[11px] text-muted-foreground">{t("draft.confidence", { value: Math.round(m.meta.confidence * 100) })}</span>}
        {receipt && (
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground" data-testid="read-receipt" data-state={receipt}>
            {receipt === "read" ? <CheckCheck className="size-3.5 text-primary" aria-hidden /> : <Check className="size-3.5" aria-hidden />}
            {t(receipt)}
          </span>
        )}
      </div>
    </div>
  );
}
