import { createFileRoute } from "@tanstack/react-router";

import { requestHasAccess } from "@/server/access.server";
import { getRepository } from "@/server/db.server";

export const Route = createFileRoute("/api/photos/$id")({
  server: {
    handlers: {
      GET: ({ request, params }) => {
        if (!requestHasAccess(request)) return new Response("Site code required", { status: 401 });
        const photo = getRepository().getPhoto(params.id);
        if (!photo) return new Response("Not found", { status: 404 });
        return new Response(new Uint8Array(photo.bytes), {
          headers: {
            "content-type": photo.mime,
            // Photo ids never change content, so browsers can keep them for good.
            "cache-control": "private, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
