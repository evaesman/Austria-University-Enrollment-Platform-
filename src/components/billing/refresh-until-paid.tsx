"use client";
import * as React from "react";
import { useRouter } from "next/navigation";

/** Refreshes the page every few seconds (for up to two minutes) while a Stripe webhook is on its way. */
export function RefreshUntilPaid({ intervalMs = 3000 }: { intervalMs?: number }) {
  const router = useRouter();
  React.useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      if (++n > 40) return clearInterval(id);
      router.refresh();
    }, intervalMs);
    return () => clearInterval(id);
  }, [router, intervalMs]);
  return null;
}
