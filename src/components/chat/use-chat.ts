"use client";
import * as React from "react";
import type { ChatDraft, ChatMessage } from "@/server/chat/queries";
import type { ConversationState } from "@/server/chat/state";

const POLL_MS = 10_000;

function mergeMessages(list: ChatMessage[], incoming: ChatMessage[]) {
  if (!incoming.length) return list;
  const byId = new Map(list.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

/**
 * Live conversation state: SSE first (EventSource reconnects by itself), polling every 10 s while the
 * stream is down. Marks incoming messages as read while the tab is visible.
 */
export function useChat(opts: {
  conversationId: string;
  viewer: "student" | "staff";
  initialMessages: ChatMessage[];
  initialHasMore: boolean;
  initialState: ConversationState;
  initialDrafts?: ChatDraft[];
}) {
  const { conversationId, viewer } = opts;
  const [messages, setMessages] = React.useState(opts.initialMessages);
  const [hasMore, setHasMore] = React.useState(opts.initialHasMore);
  const [state, setState] = React.useState(opts.initialState);
  const [drafts, setDrafts] = React.useState<ChatDraft[]>(opts.initialDrafts ?? []);
  const [connected, setConnected] = React.useState(false);
  const [otherRead, setOtherRead] = React.useState(0); // bumps when the other side reads
  const latest = React.useRef<string | null>(opts.initialMessages.at(-1)?.createdAt ?? null);
  const base = `/api/chat/${conversationId}`;

  const add = React.useCallback((incoming: ChatMessage[]) => {
    setMessages((list) => mergeMessages(list, incoming));
    const last = incoming.at(-1)?.createdAt;
    if (last && (!latest.current || last > latest.current)) latest.current = last;
  }, []);

  const markRead = React.useCallback(() => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    fetch(`${base}/read`, { method: "POST" }).catch(() => {});
  }, [base]);

  const catchUp = React.useCallback(async () => {
    const q = latest.current ? `?after=${encodeURIComponent(latest.current)}` : "";
    const res = await fetch(`${base}/messages${q}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { messages: ChatMessage[]; state: ConversationState; drafts: ChatDraft[] };
    add(data.messages);
    setState(data.state);
    if (viewer === "staff") setDrafts(data.drafts);
    if (data.messages.some((m) => isFromOtherSide(m, viewer))) markRead();
  }, [add, base, markRead, viewer]);

  // Read receipts: reload the visible page so readAt values are current.
  const catchUpReadState = React.useCallback(() => {
    fetch(`${base}/messages`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { messages: ChatMessage[] } | null) => d && setMessages((list) => mergeMessages(list, d.messages)))
      .catch(() => {});
  }, [base]);

  // Stream + polling fallback.
  React.useEffect(() => {
    let es: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    let alive = true;
    const startPolling = () => {
      if (!poll) poll = setInterval(() => catchUp().catch(() => {}), POLL_MS);
    };
    const stopPolling = () => {
      if (poll) clearInterval(poll);
      poll = null;
    };
    if (typeof EventSource === "undefined") {
      startPolling();
    } else {
      es = new EventSource(`${base}/stream`);
      es.addEventListener("ready", () => {
        if (!alive) return;
        setConnected(true);
        stopPolling();
        // Anything sent while we were reconnecting.
        catchUp().catch(() => {});
      });
      es.addEventListener("message", (e) => {
        const m = JSON.parse((e as MessageEvent).data) as ChatMessage;
        add([m]);
        if (isFromOtherSide(m, viewer)) markRead();
        window.dispatchEvent(new CustomEvent("chat:message", { detail: m }));
      });
      es.addEventListener("read", (e) => {
        const { by } = JSON.parse((e as MessageEvent).data) as { by: string };
        if ((viewer === "student" && by === "STAFF") || (viewer === "staff" && by === "STUDENT")) {
          setOtherRead((n) => n + 1);
          catchUpReadState();
        }
      });
      es.addEventListener("state", (e) => setState(JSON.parse((e as MessageEvent).data)));
      es.addEventListener("drafts", (e) => setDrafts(JSON.parse((e as MessageEvent).data)));
      es.onerror = () => {
        setConnected(false);
        startPolling();
      };
    }
    markRead();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        markRead();
        catchUp().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      es?.close();
      stopPolling();
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  const loadOlder = React.useCallback(async () => {
    const first = messages[0];
    if (!first) return;
    const res = await fetch(`${base}/messages?before=${encodeURIComponent(first.createdAt)}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { messages: ChatMessage[]; hasMore: boolean };
    setMessages((list) => mergeMessages(list, data.messages));
    setHasMore(data.hasMore);
  }, [base, messages]);

  return { messages, add, hasMore, loadOlder, state, setState, drafts, setDrafts, connected, otherRead, refresh: catchUp };
}

export function isFromOtherSide(m: ChatMessage, viewer: "student" | "staff") {
  if (m.isInternal) return false;
  return viewer === "student" ? m.senderType !== "STUDENT" : m.senderType === "STUDENT";
}

/** Browser time zone after mount (the server renders in Vienna time, which avoids a hydration mismatch). */
export function useClientTimeZone(fallback = "Europe/Vienna") {
  const [tz, setTz] = React.useState(fallback);
  React.useEffect(() => {
    try {
      setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || fallback);
    } catch {
      // keep fallback
    }
  }, [fallback]);
  return tz;
}
