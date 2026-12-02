"use client";
import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Bot, Hand, Loader2, Sparkles, Trash2, Undo2, UserRound, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { cn, initials } from "@/lib/utils";
import { parseWorkingHours, zonedTimeToday } from "@/lib/working-hours";
import type { ChatDraft, ChatMessage } from "@/server/chat/queries";
import type { ConversationState } from "@/server/chat/state";
import { discardDraftAction, handBackAction, requestHumanAction, sendStaffMessageAction, sendStudentMessageAction, setHandlerModeAction } from "@/server/chat/actions";
import { useChat, useClientTimeZone } from "./use-chat";
import { MessageList, type DocHref } from "./message-list";
import { Composer, type Outgoing, type VaultDoc } from "./composer";

export type AgentCard = {
  name: string;
  languages: string[];
  workingHours: unknown;
  typicalReplyMins: number;
  online: boolean;
} | null;

type Common = {
  conversationId: string;
  initialMessages: ChatMessage[];
  initialHasMore: boolean;
  initialState: ConversationState;
  vaultDocs: VaultDoc[];
  docHref: DocHref;
  slaHours: number;
};

const MODES = ["HUMAN", "AI_ASSISTED", "AI_AUTONOMOUS"] as const;

function errorText(t: ReturnType<typeof useTranslations>, code: string) {
  return t.has(`errors.${code}`) ? t(`errors.${code}`) : t("errors.failed");
}

// ───────────────────────────── Student ─────────────────────────────

export function StudentChat(props: Common & { agent: AgentCard; prefill?: string }) {
  const t = useTranslations("chat");
  const locale = useLocale();
  const tz = useClientTimeZone();
  const chat = useChat({ ...props, viewer: "student" });
  const composer = React.useRef<{ setText: (s: string) => void; focus: () => void }>(null);
  const [asking, setAsking] = React.useState(false);
  const aiMode = chat.state.mode !== "HUMAN";

  React.useEffect(() => {
    if (props.prefill) composer.current?.setText(props.prefill);
  }, [props.prefill]);

  const send = async (o: Outgoing) => {
    const res = await sendStudentMessageAction({ body: o.body, attachments: o.attachments, locale });
    if (!res.ok) {
      toast.error(errorText(t, res.error));
      return false;
    }
    chat.add([res.message]);
    return true;
  };

  return (
    <div className="flex h-[calc(100dvh-13rem)] min-h-[28rem] flex-col overflow-hidden rounded-lg border bg-card lg:h-[calc(100dvh-10rem)]" data-testid="student-chat">
      <StudentHeader agent={props.agent} tz={tz} locale={locale} />
      <ModeLabel state={chat.state} agentName={props.agent?.name ?? null} />
      {!chat.connected && <Offline />}
      <MessageList messages={chat.messages} viewer="student" hasMore={chat.hasMore} onLoadOlder={chat.loadOlder} tz={tz} locale={locale} docHref={props.docHref} />
      <Composer
        ref={composer}
        onSend={send}
        vaultDocs={props.vaultDocs}
        chips={[t("chips.nextStep"), t("chips.deadline"), t("chips.returned")]}
        banner={
          aiMode && !chat.state.escalated ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit"
              disabled={asking}
              data-testid="talk-to-person"
              onClick={async () => {
                setAsking(true);
                const r = await requestHumanAction(props.conversationId);
                setAsking(false);
                if (!r.ok) toast.error(errorText(t, r.error));
                else chat.setState((s) => ({ ...s, escalated: true }));
              }}
            >
              {asking ? <Loader2 className="animate-spin" /> : <Hand />}
              {t("talkToPerson")}
            </Button>
          ) : aiMode && chat.state.escalated ? (
            <p className="text-xs text-muted-foreground" data-testid="escalated-note">{t("escalatedNote", { hours: props.slaHours })}</p>
          ) : null
        }
      />
    </div>
  );
}

function Offline() {
  const t = useTranslations("chat");
  return (
    <p className="flex items-center gap-2 border-b bg-status-amber-bg px-4 py-1.5 text-xs text-status-amber" role="status">
      <WifiOff className="size-3.5" aria-hidden />
      {t("reconnecting")}
    </p>
  );
}

function StudentHeader({ agent, tz, locale }: { agent: AgentCard; tz: string; locale: string }) {
  const t = useTranslations("chat");
  if (!agent) {
    return (
      <div className="flex items-center gap-3 border-b p-4" data-testid="chat-header">
        <span className="flex size-10 items-center justify-center rounded-full bg-muted" aria-hidden>
          <UserRound className="size-5" />
        </span>
        <p className="text-sm text-muted-foreground">{t("unassigned")}</p>
      </div>
    );
  }
  const hours = parseWorkingHours(agent.workingHours);
  const fmt = new Intl.DateTimeFormat(locale, { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  const from = fmt.format(zonedTimeToday(hours.start, hours.tz));
  const to = fmt.format(zonedTimeToday(hours.end, hours.tz));
  const reply = agent.typicalReplyMins >= 60 ? t("typicalReplyHours", { hours: Math.round(agent.typicalReplyMins / 60) }) : t("typicalReplyMins", { mins: agent.typicalReplyMins });
  const langNames = new Intl.DisplayNames([locale], { type: "language" });
  return (
    <div className="flex items-center gap-3 border-b p-4" data-testid="chat-header">
      <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-accent font-semibold text-accent-foreground" aria-hidden>
        {initials(agent.name)}
        <span className={cn("absolute right-0 bottom-0 size-3 rounded-full border-2 border-card", agent.online ? "bg-status-green" : "bg-status-grey")} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 font-medium">
          {agent.name}
          <span className={cn("text-xs font-normal", agent.online ? "text-status-green" : "text-muted-foreground")}>{agent.online ? t("online") : t("away")}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          {t("languages", { list: agent.languages.map((l) => langNames.of(l) ?? l).join(", ") })}
          <span aria-hidden> · </span>
          {t("workingHours", { from, to })}
          <span aria-hidden> · </span>
          {reply}
        </p>
      </div>
    </div>
  );
}

function ModeLabel({ state, agentName }: { state: ConversationState; agentName: string | null }) {
  const t = useTranslations("chat");
  const name = agentName ?? t("ourTeam");
  const Icon = state.mode === "HUMAN" ? UserRound : state.mode === "AI_ASSISTED" ? Sparkles : Bot;
  return (
    <p className="flex items-start gap-2 border-b bg-accent/50 px-4 py-2 text-sm" data-testid="mode-label" data-mode={state.mode}>
      <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <span>{t.rich(`modeLabel.${state.mode}`, { name, b: (c) => <strong>{c}</strong> })}</span>
    </p>
  );
}

// ───────────────────────────── Staff ─────────────────────────────

export function StaffChat(
  props: Common & {
    caseId: string;
    studentName: string;
    initialDrafts: ChatDraft[];
    canInternal: boolean;
    canSetMode: boolean;
  },
) {
  const t = useTranslations("chat");
  const locale = useLocale();
  const tz = useClientTimeZone();
  const chat = useChat({ ...props, viewer: "staff" });
  const composer = React.useRef<{ setText: (s: string) => void; focus: () => void }>(null);
  const [editingDraft, setEditingDraft] = React.useState<string | null>(null);
  const openedAt = React.useRef(Date.now());
  const draft = chat.drafts[0] ?? null;

  const send = async (o: Outgoing, draftId: string | null = editingDraft) => {
    const res = await sendStaffMessageAction({
      conversationId: props.conversationId,
      body: o.body,
      attachments: o.attachments,
      internal: o.internal,
      draftId: o.internal ? null : draftId,
      humanSeconds: Math.round((Date.now() - openedAt.current) / 1000),
    });
    if (!res.ok) {
      toast.error(errorText(t, res.error));
      return false;
    }
    chat.add([res.message]);
    if (!o.internal) {
      setEditingDraft(null);
      chat.setDrafts([]);
    }
    openedAt.current = Date.now();
    return true;
  };

  return (
    <div className="flex h-[calc(100dvh-16rem)] min-h-[30rem] flex-col overflow-hidden rounded-lg border bg-card" data-testid="staff-chat">
      <StaffBar caseId={props.caseId} conversationId={props.conversationId} state={chat.state} canSetMode={props.canSetMode} onState={chat.setState} />
      {!chat.connected && <Offline />}
      <MessageList messages={chat.messages} viewer="staff" hasMore={chat.hasMore} onLoadOlder={chat.loadOlder} tz={tz} locale={locale} docHref={props.docHref} />
      {draft && (
        <DraftPanel
          draft={draft}
          editing={editingDraft === draft.id}
          onSendAsIs={() => send({ body: draft.body, attachments: [], internal: false }, draft.id)}
          onEdit={() => {
            setEditingDraft(draft.id);
            composer.current?.setText(draft.body);
          }}
          onDiscard={async () => {
            const r = await discardDraftAction(draft.id);
            if (!r.ok) toast.error(errorText(t, r.error));
            else {
              chat.setDrafts([]);
              setEditingDraft(null);
            }
          }}
        />
      )}
      <Composer ref={composer} onSend={(o) => send(o)} vaultDocs={props.vaultDocs} canInternal={props.canInternal} caseId={props.caseId} />
    </div>
  );
}

function StaffBar({
  caseId,
  conversationId,
  state,
  canSetMode,
  onState,
}: {
  caseId: string;
  conversationId: string;
  state: ConversationState;
  canSetMode: boolean;
  onState: (fn: (s: ConversationState) => ConversationState) => void;
}) {
  const t = useTranslations("chat");
  const [busy, setBusy] = React.useState(false);
  return (
    <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center sm:justify-between" data-testid="staff-bar">
      <p className="text-sm" data-testid="mode-label" data-mode={state.mode}>
        <span className="font-medium">{t(`modeName.${state.mode}`)}</span>
        <span className="text-muted-foreground"> · {t(`staffMode.${state.mode}`)}</span>
        {state.flagOverride && <span className="block text-xs text-status-amber">{t("flagOverride")}</span>}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {state.escalated && (
          <span className="rounded-full bg-status-red-bg px-2 py-0.5 text-xs font-medium text-status-red" data-testid="escalated-badge">
            {t("escalated")}
          </span>
        )}
        {state.escalated && state.mode !== "HUMAN" && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await handBackAction(conversationId);
              setBusy(false);
              if (r.ok) onState((s) => ({ ...s, escalated: false }));
            }}
          >
            <Undo2 />
            {t("handBack")}
          </Button>
        )}
        {canSetMode && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            {t("modeSwitch")}
            <NativeSelect
              className="h-9 w-auto"
              value={state.caseMode}
              disabled={busy}
              data-testid="mode-select"
              onChange={async (e) => {
                const mode = e.target.value as ConversationState["mode"];
                setBusy(true);
                const r = await setHandlerModeAction(caseId, mode);
                setBusy(false);
                if (!r.ok) toast.error(t("errors.failed"));
                else onState((s) => ({ ...s, caseMode: mode, mode: s.flagOverride ? s.mode : mode }));
              }}
            >
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {t(`modeName.${m}`)}
                </option>
              ))}
            </NativeSelect>
          </label>
        )}
      </div>
    </div>
  );
}

function DraftPanel({
  draft,
  editing,
  onSendAsIs,
  onEdit,
  onDiscard,
}: {
  draft: ChatDraft;
  editing: boolean;
  onSendAsIs: () => Promise<boolean>;
  onEdit: () => void;
  onDiscard: () => Promise<void>;
}) {
  const t = useTranslations("chat");
  const locale = useLocale();
  const [busy, setBusy] = React.useState(false);
  const dateFmt = new Intl.DateTimeFormat(locale, { timeZone: "UTC", dateStyle: "medium" });
  return (
    <div className="border-t bg-accent/40 p-3" data-testid="ai-draft">
      <p className="mb-1 flex flex-wrap items-center gap-2 text-xs font-medium">
        <Sparkles className="size-3.5 text-primary" aria-hidden />
        {editing ? t("draft.editing") : t("draft.title")}
        {draft.confidence !== null && <span className="font-normal text-muted-foreground">{t("draft.confidence", { value: Math.round(draft.confidence * 100) })}</span>}
      </p>
      {draft.needsHuman && <p className="mb-1 text-xs text-status-amber">{t("draft.needsHuman")}{draft.reason ? `: ${draft.reason}` : ""}</p>}
      {!draft.postCheckOk && <p className="mb-1 text-xs text-status-red">{t("draft.postCheckFailed")}</p>}
      {draft.body ? <p className="mb-2 rounded-md border bg-card p-2 text-sm whitespace-pre-wrap" data-testid="draft-body">{draft.body}</p> : <p className="mb-2 text-sm text-muted-foreground">{t("draft.noText")}</p>}
      {draft.sources.length > 0 && (
        <ul className="mb-2 text-xs text-muted-foreground">
          {draft.sources.map((s) => (
            <li key={s.id}>
              {t("basedOn", { label: s.label })}
              {s.checkedAt ? ` (${t("checked", { date: dateFmt.format(new Date(s.checkedAt)) })})` : ""}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={busy || !draft.body.trim()}
          data-testid="draft-send"
          onClick={async () => {
            setBusy(true);
            await onSendAsIs();
            setBusy(false);
          }}
        >
          {t("draft.sendAsIs")}
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={onEdit} data-testid="draft-edit">
          {t("draft.edit")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          data-testid="draft-discard"
          onClick={async () => {
            setBusy(true);
            await onDiscard();
            setBusy(false);
          }}
        >
          <Trash2 />
          {t("draft.discard")}
        </Button>
      </div>
    </div>
  );
}
