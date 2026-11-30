import { createFileRoute } from "@tanstack/react-router";

import { getRepository } from "@/server/db.server";

/** For the host's health check and uptime pingers: cheap, uncached, touches the database. */
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          { ok: true, version: getRepository().version() },
          { headers: { "cache-control": "no-store" } },
        ),
    },
  },
});
