import { Client } from "pg";
import { MemoryRealtimeTransport } from "./memory";
import type { RealtimeEvent, RealtimeTransport, Unsubscribe } from "./types";

const CHANNEL = "realtime";

/**
 * Postgres LISTEN/NOTIFY: works across several app instances without extra infrastructure.
 * One listening connection per process; events are dispatched to local subscribers in memory.
 * Publishing goes through NOTIFY so every instance (including this one) receives it exactly once.
 */
export class PostgresRealtimeTransport implements RealtimeTransport {
  name = "postgres";
  private local = new MemoryRealtimeTransport();
  private listener: Client | null = null;
  private connecting: Promise<Client> | null = null;
  private publisher: Client | null = null;
  private publisherConnecting: Promise<Client> | null = null;

  constructor(private url: string) {}

  private async listen(): Promise<Client> {
    if (this.listener) return this.listener;
    if (!this.connecting) {
      this.connecting = (async () => {
        const c = new Client({ connectionString: this.url });
        c.on("notification", (n) => {
          if (n.channel !== CHANNEL || !n.payload) return;
          try {
            const { topic, event } = JSON.parse(n.payload) as { topic: string; event: RealtimeEvent };
            this.local.dispatch(topic, event);
          } catch {
            // ignore malformed payloads
          }
        });
        c.on("error", (e) => {
          console.error("[realtime] listener error, reconnecting", e.message);
          this.listener = null;
          this.connecting = null;
          setTimeout(() => this.listen().catch(() => {}), 1000);
        });
        await c.connect();
        await c.query(`LISTEN ${CHANNEL}`);
        this.listener = c;
        return c;
      })().catch((e) => {
        this.connecting = null;
        throw e;
      });
    }
    return this.connecting;
  }

  private async pub(): Promise<Client> {
    if (this.publisher) return this.publisher;
    if (!this.publisherConnecting) {
      this.publisherConnecting = (async () => {
        const c = new Client({ connectionString: this.url });
        c.on("error", () => {
          this.publisher = null;
          this.publisherConnecting = null;
        });
        await c.connect();
        this.publisher = c;
        return c;
      })().catch((e) => {
        this.publisherConnecting = null;
        throw e;
      });
    }
    return this.publisherConnecting;
  }

  async publish(topic: string, event: RealtimeEvent) {
    try {
      const c = await this.pub();
      await c.query("SELECT pg_notify($1, $2)", [CHANNEL, JSON.stringify({ topic, event })]);
    } catch (e) {
      // Delivery is best-effort: clients also poll, so a lost event only delays an update.
      console.error("[realtime] publish failed", (e as Error).message);
      this.local.dispatch(topic, event);
    }
  }

  async subscribe(topics: string[], handler: (topic: string, event: RealtimeEvent) => void): Promise<Unsubscribe> {
    await this.listen().catch((e) => console.error("[realtime] listen failed", (e as Error).message));
    return this.local.subscribe(topics, handler);
  }
}
