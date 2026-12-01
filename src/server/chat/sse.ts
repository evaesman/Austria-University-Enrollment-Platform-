/** Server-Sent Events helpers shared by the chat and user streams. */
export const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
  // Next's built-in gzip would buffer the stream.
  "Content-Encoding": "none",
};

export function sseStream(
  signal: AbortSignal,
  setup: (send: (event: string, data: unknown) => void) => Promise<() => void>,
  opts: { pingMs?: number; onPing?: () => Promise<void> | void } = {},
) {
  const enc = new TextEncoder();
  let cleanup: (() => void) | null = null;
  let closed = false;
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (s: string) => {
        if (closed) return;
        try {
          controller.enqueue(enc.encode(s));
        } catch {
          closed = true;
        }
      };
      const send = (event: string, data: unknown) => write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      write("retry: 3000\n\n");
      const unsubscribe = await setup(send);
      const ping = setInterval(() => {
        write(": ping\n\n");
        Promise.resolve(opts.onPing?.()).catch(() => {});
      }, opts.pingMs ?? 20_000);
      cleanup = () => {
        clearInterval(ping);
        unsubscribe();
      };
      const close = () => {
        if (closed && !cleanup) return;
        closed = true;
        cleanup?.();
        cleanup = null;
        try {
          controller.close();
        } catch {
          // already closed
        }
      };
      if (signal.aborted) close();
      else signal.addEventListener("abort", close, { once: true });
    },
    cancel() {
      closed = true;
      cleanup?.();
      cleanup = null;
    },
  });
}
