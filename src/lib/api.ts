import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { MAX_UPDATE_PHOTOS, UPDATE_CATEGORIES, UPDATE_LANGUAGES } from "@/lib/kaarya";

import { currentRequestHasAccess, grantAccess, siteCodeRequired } from "@/server/access.server";
import { getRepository, type StoredPhoto } from "@/server/db.server";
import { publish } from "@/server/events.server";

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const id = z.string().regex(/^[A-Za-z0-9_-]{4,120}$/u);
const actor = z.string().trim().min(1).max(60);
const category = z.enum(UPDATE_CATEGORIES);

const updatePayload = z.object({
  id,
  createdAt: z.string().refine((value) => !Number.isNaN(Date.parse(value)), "Invalid date"),
  language: z.enum(UPDATE_LANGUAGES),
  transcript: z.string().trim().min(1).max(4000),
  worker: actor,
  overrides: z
    .array(
      z.object({
        text: z.string().max(1000),
        category: z.union([category, z.null(), z.literal("discard")]),
      }),
    )
    .max(60)
    .default([]),
  photos: z
    .array(
      z.object({
        id,
        name: z.string().max(120),
        width: z.number().int().positive().max(10000).optional(),
        height: z.number().int().positive().max(10000).optional(),
      }),
    )
    .max(MAX_UPDATE_PHOTOS)
    .default([]),
});

export type UpdatePayload = z.input<typeof updatePayload>;

class LockedError extends Error {
  constructor() {
    super("SITE_CODE_REQUIRED");
  }
}

function guard() {
  if (!currentRequestHasAccess()) throw new LockedError();
}

function changed(count: number) {
  const repository = getRepository();
  const version = repository.version();
  if (count > 0) publish(version);
  return { changed: count, version };
}

/** An offline update keeps its original time, within reason. */
function clampCreatedAt(value: string) {
  const time = Date.parse(value);
  const now = Date.now();
  if (time > now + 5 * 60_000 || time < now - 45 * 24 * 60 * 60_000)
    return new Date(now).toISOString();
  return new Date(time).toISOString();
}

export const fetchLog = createServerFn({ method: "GET" }).handler(async () => {
  if (!currentRequestHasAccess()) {
    return { locked: true as const, siteCodeRequired: true };
  }
  const repository = getRepository();
  return {
    locked: false as const,
    siteCodeRequired: siteCodeRequired(),
    updates: repository.listUpdates(),
    settings: repository.getSettings(),
    version: repository.version(),
  };
});

export const unlockSite = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ code: z.string().max(200) }).parse(input))
  .handler(async ({ data }) => ({ ok: grantAccess(data.code) }));

export const submitUpdate = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    if (!(input instanceof FormData)) throw new Error("Expected form data");
    return input;
  })
  .handler(async ({ data }) => {
    guard();
    const payload = updatePayload.parse(JSON.parse(String(data.get("payload") ?? "null")));
    const files = data.getAll("photo").filter((entry): entry is File => entry instanceof File);

    const photos: StoredPhoto[] = [];
    for (const [index, file] of files.slice(0, MAX_UPDATE_PHOTOS).entries()) {
      const meta = payload.photos[index];
      if (!meta || !PHOTO_TYPES.has(file.type) || file.size > MAX_PHOTO_BYTES || file.size === 0)
        continue;
      photos.push({
        id: meta.id,
        name: meta.name || file.name || "photo.jpg",
        mime: file.type,
        ...(meta.width ? { width: meta.width } : {}),
        ...(meta.height ? { height: meta.height } : {}),
        bytes: new Uint8Array(await file.arrayBuffer()),
      });
    }

    const repository = getRepository();
    const result = repository.addUpdate({
      id: payload.id,
      createdAt: clampCreatedAt(payload.createdAt),
      language: payload.language,
      transcript: payload.transcript,
      worker: payload.worker,
      overrides: payload.overrides,
      photos,
    });
    return { update: result.update, ...changed(result.created ? 1 : 0) };
  });

export const changeStatus = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        itemIds: z.array(z.string().min(1).max(200)).min(1).max(100),
        status: z.enum(["open", "ordered", "delivered", "done", "resolved"]),
        by: actor,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    guard();
    return changed(getRepository().setStatus(data.itemIds, data.status, data.by));
  });

export const moveItem = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({ itemId: z.string().min(1).max(200), category: category.nullable(), by: actor })
      .parse(input),
  )
  .handler(async ({ data }) => {
    guard();
    return changed(getRepository().moveItem(data.itemId, data.category, data.by));
  });

export const deleteUpdate = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ id, by: actor }).parse(input))
  .handler(async ({ data }) => {
    guard();
    return changed(getRepository().deleteUpdate(data.id, data.by));
  });

export const manageDemo = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({ action: z.enum(["remove", "restore"]), by: actor }).parse(input),
  )
  .handler(async ({ data }) => {
    guard();
    const repository = getRepository();
    const count =
      data.action === "remove" ? repository.removeDemo(data.by) : repository.restoreDemo(data.by);
    return changed(Math.max(1, count));
  });

export const saveSiteSettings = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({ siteName: z.string().trim().min(1).max(80), by: actor }).parse(input),
  )
  .handler(async ({ data }) => {
    guard();
    getRepository().saveSettings({ siteName: data.siteName }, data.by);
    return changed(1);
  });
