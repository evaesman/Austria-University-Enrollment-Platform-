"use client";
import { useEffect, useState } from "react";

export const BADGES_EVENT = "badges:update";

/**
 * Opens the per-user event stream and re-broadcasts it as window events:
 * `badges:update` (counts by nav key), `inbox:update`, and `app:refresh-notifications`.
 * Falls back to polling the badge endpoint every 30 s while the stream is down.
 */
export function LiveUpdates() {
  useEffect(() => {
    let es: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    const emitBadges = (b: Record<string, number | boolean>) => {
      window.dispatchEvent(new CustomEvent(BADGES_EVENT, { detail: b }));
      window.dispatchEvent(new Event("app:refresh-notifications"));
    };
    const pollOnce = () =>
      fetch("/api/me/badges", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((b) => b && emitBadges(b))
        .catch(() => {});
    if (typeof EventSource === "undefined") {
      poll = setInterval(pollOnce, 30_000);
    } else {
      es = new EventSource("/api/realtime/me");
      es.addEventListener("badges", (e) => emitBadges(JSON.parse((e as MessageEvent).data)));
      es.addEventListener("inbox", (e) => window.dispatchEvent(new CustomEvent("inbox:update", { detail: JSON.parse((e as MessageEvent).data) })));
      es.addEventListener("open", () => {
        if (poll) clearInterval(poll);
        poll = null;
      });
      es.onerror = () => {
        if (!poll) poll = setInterval(pollOnce, 30_000);
      };
    }
    return () => {
      es?.close();
      if (poll) clearInterval(poll);
    };
  }, []);
  return null;
}

/** A number that follows live badge updates (e.g. the dashboard chat card). */
export function LiveCount({ navKey, initial, className }: { navKey: string; initial: number; className?: string }) {
  const [n, setN] = useState(initial);
  useEffect(() => {
    const h = (e: Event) => {
      const v = (e as CustomEvent<Record<string, number | boolean>>).detail[navKey];
      if (typeof v === "number") setN(v);
    };
    window.addEventListener(BADGES_EVENT, h);
    return () => window.removeEventListener(BADGES_EVENT, h);
  }, [navKey]);
  if (n <= 0) return null;
  return (
    <span className={className} data-testid={`live-count-${navKey}`}>
      {n > 99 ? "99+" : n}
    </span>
  );
}
