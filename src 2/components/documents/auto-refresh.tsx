"use client";
import * as React from "react";
import { useRouter } from "next/navigation";

/**
 * While a document is still being checked, polls a small status endpoint and refreshes the page once
 * when something changed. (Calling router.refresh() on a timer would race with the user's own navigation.)
 */
export function AutoRefresh({ active, signature, caseId, intervalMs = 1500 }: { active: boolean; signature: string; caseId?: string; intervalMs?: number }) {
  const router = useRouter();
  React.useEffect(() => {
    if (!active) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await fetch(`/api/documents/status${caseId ? `?caseId=${caseId}` : ""}`, { cache: "no-store" });
        const body = (await res.json()) as { signature?: string };
        if (!stopped && body.signature && body.signature !== signature) {
          stopped = true;
          router.refresh();
          return;
        }
      } catch {}
      if (!stopped) timer = setTimeout(tick, intervalMs);
    };
    timer = setTimeout(tick, intervalMs);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [active, signature, caseId, intervalMs, router]);
  return null;
}
