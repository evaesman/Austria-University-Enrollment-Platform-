"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-renders the inbox when a conversation changes (events come from the user stream in LiveUpdates). */
export function InboxLive() {
  const router = useRouter();
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const handler = () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => router.refresh(), 300);
    };
    window.addEventListener("inbox:update", handler);
    // Fallback so SLA timers and order stay fresh without a stream.
    const iv = setInterval(handler, 60_000);
    return () => {
      window.removeEventListener("inbox:update", handler);
      clearInterval(iv);
      if (t) clearTimeout(t);
    };
  }, [router]);
  return null;
}
