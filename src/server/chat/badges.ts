import type { Actor } from "@/lib/permissions";
import { getStudentBadges, getStudentCase } from "@/server/cases/student-case";
import { officeChatBadge } from "./queries";

/** Live badge counts by nav key, for the sidebar, the mobile tab bar and the dashboard. */
export async function badgesFor(user: Actor): Promise<Record<string, number | boolean>> {
  if (user.role === "STUDENT") {
    const c = await getStudentCase(user.id);
    return getStudentBadges(c?.id);
  }
  return { chat: await officeChatBadge(user) };
}
