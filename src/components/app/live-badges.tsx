"use client";
// Placeholder-free: refreshes sidebar badges when chat events arrive (wired fully in M4).
import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";

export function LiveBadges({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  useEffect(() => {
    const handler = () => router.refresh();
    window.addEventListener(`chat:update:${conversationId}`, handler);
    return () => window.removeEventListener(`chat:update:${conversationId}`, handler);
  }, [conversationId, router]);
  return null;
}
