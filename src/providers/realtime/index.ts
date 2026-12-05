import { MemoryRealtimeTransport } from "./memory";
import { PostgresRealtimeTransport } from "./postgres";
import type { RealtimeTransport } from "./types";

export * from "./types";

const g = globalThis as unknown as { realtime?: RealtimeTransport };

/** Postgres LISTEN/NOTIFY when a database URL is set (REALTIME_TRANSPORT=memory forces in-process). */
export function getRealtime(): RealtimeTransport {
  if (!g.realtime) {
    // LISTEN needs a direct connection: a transaction pooler (e.g. Neon's pooled URL) drops it between queries.
    const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
    g.realtime = url && process.env.REALTIME_TRANSPORT !== "memory" ? new PostgresRealtimeTransport(withoutPrismaParams(url)) : new MemoryRealtimeTransport();
  }
  return g.realtime;
}

export const topics = {
  conversation: (id: string) => `conv:${id}`,
  user: (id: string) => `user:${id}`,
  staff: "staff",
};

/** node-postgres does not understand Prisma's `schema` parameter. */
function withoutPrismaParams(url: string) {
  try {
    const u = new URL(url);
    u.searchParams.delete("schema");
    return u.toString();
  } catch {
    return url;
  }
}
