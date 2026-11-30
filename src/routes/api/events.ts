import { createFileRoute } from "@tanstack/react-router";

import { requestHasAccess } from "@/server/access.server";
import { getRepository } from "@/server/db.server";
import { subscribe } from "@/server/events.server";

/** Server-Sent Events: tells every open board the log's version whenever it changes. */
export const Route = createFileRoute("/api/events")({
  server: {
    handlers: {
      GET: ({ request }) => {
        if (!requestHasAccess(request)) return new Response("Site code required", { status: 401 });

        const encoder = new TextEncoder();
        let cleanup = () => {};
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            let open = true;
            const write = (chunk: string) => {
              if (!open) return;
              try {
                controller.enqueue(encoder.encode(chunk));
              } catch {
                cleanup();
              }
            };
            const sendVersion = (version: number) => write(`event: version\ndata: ${version}\n\n`);

            write("retry: 3000\n\n");
            sendVersion(getRepository().version());
            const unsubscribe = subscribe(sendVersion);
            const heartbeat = setInterval(() => write(": keep-alive\n\n"), 20_000);

            cleanup = () => {
              if (!open) return;
              open = false;
              clearInterval(heartbeat);
              unsubscribe();
              try {
                controller.close();
              } catch {
                // already closed by the client
              }
            };
            request.signal.addEventListener("abort", cleanup);
          },
          cancel() {
            cleanup();
          },
        });

        return new Response(stream, {
          headers: {
            "content-type": "text/event-stream; charset=utf-8",
            "cache-control": "no-cache, no-transform",
            "x-accel-buffering": "no",
          },
        });
      },
    },
  },
});
