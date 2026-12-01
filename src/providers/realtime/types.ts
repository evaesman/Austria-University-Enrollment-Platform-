/**
 * Realtime fan-out (section 7.2). Producers publish small events on a topic; SSE route handlers
 * subscribe and load whatever the subscriber may see. Payloads never carry message bodies, so a
 * leaked event reveals nothing and per-user permissions are applied at read time.
 *
 * Topics: `conv:<conversationId>`, `user:<userId>`, `staff` (inbox changes for seniors/admins).
 */
export type RealtimeEvent =
  | { type: "message"; conversationId: string; messageId: string; internal?: boolean }
  | { type: "read"; conversationId: string; by: "STUDENT" | "STAFF" }
  | { type: "conversation"; conversationId: string } // mode, escalation, drafts changed
  | { type: "draft"; conversationId: string }
  | { type: "badges" }
  | { type: "inbox"; conversationId: string };

export type Unsubscribe = () => void;

export interface RealtimeTransport {
  name: string;
  publish(topic: string, event: RealtimeEvent): Promise<void>;
  subscribe(topics: string[], handler: (topic: string, event: RealtimeEvent) => void): Promise<Unsubscribe>;
}
