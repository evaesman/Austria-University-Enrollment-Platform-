import type { RealtimeEvent, RealtimeTransport, Unsubscribe } from "./types";

type Handler = (topic: string, event: RealtimeEvent) => void;

/** Single-process fan-out. Used by unit tests and as the dispatcher inside the Postgres transport. */
export class MemoryRealtimeTransport implements RealtimeTransport {
  name = "memory";
  private handlers = new Map<string, Set<Handler>>();

  dispatch(topic: string, event: RealtimeEvent) {
    for (const h of this.handlers.get(topic) ?? []) {
      try {
        h(topic, event);
      } catch (e) {
        console.error("[realtime] handler failed", e);
      }
    }
  }

  async publish(topic: string, event: RealtimeEvent) {
    this.dispatch(topic, event);
  }

  async subscribe(topics: string[], handler: Handler): Promise<Unsubscribe> {
    for (const t of topics) {
      if (!this.handlers.has(t)) this.handlers.set(t, new Set());
      this.handlers.get(t)!.add(handler);
    }
    return () => {
      for (const t of topics) {
        const set = this.handlers.get(t);
        set?.delete(handler);
        if (set && set.size === 0) this.handlers.delete(t);
      }
    };
  }

  subscriberCount() {
    let n = 0;
    for (const s of this.handlers.values()) n += s.size;
    return n;
  }
}
