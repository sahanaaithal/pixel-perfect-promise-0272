import { createFileRoute } from "@tanstack/react-router";

import { isUpdateLanguage } from "@/lib/types";
import { requestHasAccess } from "@/server/access.server";
import { MAX_SPEECH_CHARS, speechSynthesisAvailable, synthesize } from "@/server/speech.server";

/** POST { lang, text } → WAV. The custom header keeps other sites from using it. */
export const Route = createFileRoute("/api/speak")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (request.headers.get("x-kaarya") !== "1")
          return new Response("Forbidden", { status: 403 });
        if (!requestHasAccess(request)) return new Response("Site code required", { status: 401 });
        const body = (await request.json().catch(() => null)) as {
          lang?: unknown;
          text?: unknown;
        } | null;
        const text = typeof body?.text === "string" ? body.text.trim() : "";
        if (!isUpdateLanguage(body?.lang) || !text || text.length > MAX_SPEECH_CHARS) {
          return new Response("Bad request", { status: 400 });
        }
        if (!(await speechSynthesisAvailable())) {
          return Response.json({ error: "tts-unavailable" }, { status: 503 });
        }
        try {
          const audio = await synthesize(text, body.lang);
          return new Response(new Uint8Array(audio), {
            headers: { "content-type": "audio/wav", "cache-control": "no-store" },
          });
        } catch {
          return Response.json({ error: "tts-failed" }, { status: 500 });
        }
      },
    },
  },
});
