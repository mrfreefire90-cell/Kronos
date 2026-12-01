import { bus } from "@/lib/events";
import { buildSnapshot } from "@/lib/snapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Realtime feed (Server-Sent Events). Pushes a snapshot whenever the store changes in this
 * instance (debounced), plus a periodic refresh so changes made by other instances — or by
 * time-based robot states — also arrive.
 */
export async function GET(req: Request) {
  const encoder = new TextEncoder();
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let interval: ReturnType<typeof setInterval> | null = null;
  let onChange: (() => void) | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const send = async () => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(await buildSnapshot())}\n\n`));
        } catch {
          /* stream closed */
        }
      };
      onChange = () => {
        if (timer) return;
        timer = setTimeout(() => {
          timer = null;
          void send();
        }, 200);
      };
      bus.on("change", onChange);
      interval = setInterval(() => void send(), 5000);
      controller.enqueue(encoder.encode("retry: 3000\n\n"));
      await send();
    },
    cancel() {
      closed = true;
    },
  });

  req.signal.addEventListener("abort", () => {
    closed = true;
    if (onChange) bus.off("change", onChange);
    if (timer) clearTimeout(timer);
    if (interval) clearInterval(interval);
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
