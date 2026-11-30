import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { extractMaterial, formatEnglishCategory } from "@/lib/classify";
import {
  createDemoUpdates,
  createUpdate,
  isUpdateCategory,
  type ItemOverride,
  type ItemStatus,
  type PhotoRef,
  type SiteUpdate,
  type UpdateCategory,
  type UpdateItem,
  type UpdateLanguage,
} from "@/lib/kaarya";

export interface StoredPhoto {
  id: string;
  name: string;
  mime: string;
  width?: number;
  height?: number;
  bytes: Uint8Array;
}

export interface SiteSettings {
  siteName: string;
}

const MIGRATIONS: string[] = [
  `
  CREATE TABLE updates (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    received_at TEXT NOT NULL,
    language TEXT NOT NULL,
    transcript TEXT NOT NULL,
    worker TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX updates_created ON updates (created_at);

  CREATE TABLE items (
    id TEXT PRIMARY KEY,
    update_id TEXT NOT NULL REFERENCES updates (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    category TEXT,
    text TEXT NOT NULL,
    summary TEXT,
    material_key TEXT,
    material_qty REAL,
    material_unit TEXT,
    urgent INTEGER NOT NULL DEFAULT 0,
    manual INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    status_at TEXT,
    status_by TEXT
  );
  CREATE INDEX items_update ON items (update_id);

  CREATE TABLE photos (
    id TEXT PRIMARY KEY,
    update_id TEXT NOT NULL REFERENCES updates (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    name TEXT NOT NULL,
    mime TEXT NOT NULL,
    width INTEGER,
    height INTEGER,
    bytes BLOB NOT NULL
  );
  CREATE INDEX photos_update ON photos (update_id);

  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  -- Every change is logged; the newest id doubles as the log's version for sync.
  CREATE TABLE events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at TEXT NOT NULL,
    kind TEXT NOT NULL,
    subject TEXT,
    actor TEXT,
    detail TEXT
  );
  `,
];

function migrate(db: DatabaseSync) {
  const row = db.prepare("PRAGMA user_version").get() as { user_version: number } | undefined;
  const current = row?.user_version ?? 0;
  for (let version = current; version < MIGRATIONS.length; version += 1) {
    db.exec("BEGIN");
    try {
      db.exec(MIGRATIONS[version] ?? "");
      db.exec(`PRAGMA user_version = ${version + 1}`);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}

export function openDatabase(file: string) {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  if (file !== ":memory:") db.exec("PRAGMA journal_mode = WAL;");
  migrate(db);
  return db;
}

function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

type Row = Record<string, unknown>;

const str = (value: unknown) => (typeof value === "string" ? value : undefined);
const num = (value: unknown) => (typeof value === "number" ? value : undefined);

function rowToItem(row: Row): UpdateItem {
  const category = isUpdateCategory(row["category"]) ? row["category"] : null;
  const materialKey = str(row["material_key"]);
  const qty = num(row["material_qty"]);
  const summary = str(row["summary"]);
  const statusAt = str(row["status_at"]);
  const statusBy = str(row["status_by"]);
  return {
    id: String(row["id"]),
    category,
    text: String(row["text"]),
    ...(summary ? { summary } : {}),
    ...(materialKey
      ? {
          material: {
            key: materialKey,
            unit: str(row["material_unit"]) ?? "nos",
            ...(qty === undefined ? {} : { qty }),
          },
        }
      : {}),
    urgent: row["urgent"] === 1,
    manual: row["manual"] === 1,
    status: (str(row["status"]) ?? "open") as ItemStatus,
    ...(statusAt ? { statusAt } : {}),
    ...(statusBy ? { statusBy } : {}),
  };
}

export function createRepository(db: DatabaseSync) {
  const logEvent = (
    kind: string,
    subject: string | null,
    actor: string | null,
    detail?: unknown,
  ) => {
    db.prepare("INSERT INTO events (at, kind, subject, actor, detail) VALUES (?, ?, ?, ?, ?)").run(
      new Date().toISOString(),
      kind,
      subject,
      actor,
      detail === undefined ? null : JSON.stringify(detail),
    );
  };

  const insertItems = (update: SiteUpdate) => {
    const statement = db.prepare(
      `INSERT INTO items (id, update_id, position, category, text, summary, material_key, material_qty,
        material_unit, urgent, manual, status, status_at, status_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    update.items.forEach((item, position) => {
      statement.run(
        item.id,
        update.id,
        position,
        item.category,
        item.text,
        item.summary ?? null,
        item.material?.key ?? null,
        item.material?.qty ?? null,
        item.material?.unit ?? null,
        item.urgent ? 1 : 0,
        item.manual ? 1 : 0,
        item.status,
        item.statusAt ?? null,
        item.statusBy ?? null,
      );
    });
  };

  const insertUpdateRow = (update: SiteUpdate) => {
    db.prepare(
      `INSERT INTO updates (id, created_at, received_at, language, transcript, worker, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      update.id,
      update.createdAt,
      new Date().toISOString(),
      update.language,
      update.transcript,
      update.worker,
      update.isDemo ? 1 : 0,
    );
    insertItems(update);
  };

  const repository = {
    version(): number {
      const row = db.prepare("SELECT COALESCE(MAX(id), 0) AS version FROM events").get() as Row;
      return Number(row["version"] ?? 0);
    },

    listUpdates(): SiteUpdate[] {
      const updates = db.prepare("SELECT * FROM updates ORDER BY created_at DESC").all() as Row[];
      const items = db.prepare("SELECT * FROM items ORDER BY update_id, position").all() as Row[];
      const photos = db
        .prepare(
          "SELECT id, update_id, name, width, height FROM photos ORDER BY update_id, position",
        )
        .all() as Row[];

      const itemsByUpdate = new Map<string, UpdateItem[]>();
      for (const row of items) {
        const key = String(row["update_id"]);
        itemsByUpdate.set(key, [...(itemsByUpdate.get(key) ?? []), rowToItem(row)]);
      }
      const photosByUpdate = new Map<string, PhotoRef[]>();
      for (const row of photos) {
        const key = String(row["update_id"]);
        const width = num(row["width"]);
        const height = num(row["height"]);
        photosByUpdate.set(key, [
          ...(photosByUpdate.get(key) ?? []),
          {
            id: String(row["id"]),
            name: String(row["name"]),
            ...(width ? { width } : {}),
            ...(height ? { height } : {}),
          },
        ]);
      }

      return updates.map((row) => ({
        id: String(row["id"]),
        createdAt: String(row["created_at"]),
        language: row["language"] as UpdateLanguage,
        transcript: String(row["transcript"]),
        worker: String(row["worker"]),
        isDemo: row["is_demo"] === 1,
        items: itemsByUpdate.get(String(row["id"])) ?? [],
        photos: photosByUpdate.get(String(row["id"])) ?? [],
      }));
    },

    /**
     * Stores a worker's update. Items are rebuilt here from the transcript and the
     * worker's corrections, so the server never trusts item data from a client. A repeat
     * of an id that already exists is accepted and ignored, which makes outbox retries safe.
     */
    addUpdate(input: {
      id: string;
      createdAt: string;
      language: UpdateLanguage;
      transcript: string;
      worker: string;
      overrides: ItemOverride[];
      photos: StoredPhoto[];
    }): { created: boolean; update: SiteUpdate } {
      return transaction(db, () => {
        const existing = db.prepare("SELECT id FROM updates WHERE id = ?").get(input.id);
        const update = createUpdate({
          id: input.id,
          transcript: input.transcript,
          language: input.language,
          worker: input.worker,
          createdAt: input.createdAt,
          overrides: input.overrides,
          photos: input.photos.map(({ id, name, width, height }) => ({
            id,
            name,
            ...(width ? { width } : {}),
            ...(height ? { height } : {}),
          })),
        });
        if (existing) return { created: false, update };

        insertUpdateRow(update);
        const insertPhoto = db.prepare(
          "INSERT INTO photos (id, update_id, position, name, mime, width, height, bytes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        );
        input.photos.forEach((photo, position) => {
          insertPhoto.run(
            `${update.id}-${photo.id}`,
            update.id,
            position,
            photo.name,
            photo.mime,
            photo.width ?? null,
            photo.height ?? null,
            photo.bytes,
          );
        });
        // Photo ids are namespaced by update so clients cannot collide with each other.
        update.photos = update.photos.map((photo) => ({
          ...photo,
          id: `${update.id}-${photo.id}`,
        }));
        logEvent("update.created", update.id, update.worker, { items: update.items.length });
        return { created: true, update };
      });
    },

    setStatus(itemIds: string[], status: ItemStatus, actor: string) {
      return transaction(db, () => {
        const at = new Date().toISOString();
        const statement = db.prepare(
          "UPDATE items SET status = ?, status_at = ?, status_by = ? WHERE id = ?",
        );
        let changed = 0;
        for (const id of itemIds) changed += Number(statement.run(status, at, actor, id).changes);
        if (changed > 0) logEvent("item.status", itemIds.join(","), actor, { status });
        return changed;
      });
    },

    moveItem(itemId: string, category: UpdateCategory | null, actor: string) {
      return transaction(db, () => {
        const row = db
          .prepare(
            "SELECT items.*, updates.language AS language FROM items JOIN updates ON updates.id = items.update_id WHERE items.id = ?",
          )
          .get(itemId) as Row | undefined;
        if (!row) return 0;
        const text = String(row["text"]);
        const material = category === "materials" ? extractMaterial(text) : undefined;
        const summary =
          row["language"] === "en-IN" && category ? formatEnglishCategory(text, category) : null;
        const result = db
          .prepare(
            `UPDATE items SET category = ?, manual = 1, status = 'open', status_at = NULL, status_by = NULL,
               summary = ?, material_key = ?, material_qty = ?, material_unit = ? WHERE id = ?`,
          )
          .run(
            category,
            summary,
            material?.key ?? null,
            material?.qty ?? null,
            material?.unit ?? null,
            itemId,
          );
        if (Number(result.changes) > 0) logEvent("item.moved", itemId, actor, { category });
        return Number(result.changes);
      });
    },

    deleteUpdate(id: string, actor: string) {
      return transaction(db, () => {
        const result = db.prepare("DELETE FROM updates WHERE id = ?").run(id);
        if (Number(result.changes) > 0) logEvent("update.deleted", id, actor);
        return Number(result.changes);
      });
    },

    removeDemo(actor: string) {
      return transaction(db, () => {
        const result = db.prepare("DELETE FROM updates WHERE is_demo = 1").run();
        logEvent("demo.removed", null, actor, { count: Number(result.changes) });
        return Number(result.changes);
      });
    },

    restoreDemo(actor: string, now = new Date()) {
      return transaction(db, () => {
        db.prepare("DELETE FROM updates WHERE is_demo = 1").run();
        const demo = createDemoUpdates(now);
        for (const update of demo) insertUpdateRow(update);
        logEvent("demo.restored", null, actor, { count: demo.length });
        return demo.length;
      });
    },

    getPhoto(id: string): { mime: string; bytes: Uint8Array } | undefined {
      const row = db.prepare("SELECT mime, bytes FROM photos WHERE id = ?").get(id) as
        Row | undefined;
      if (!row) return undefined;
      return { mime: String(row["mime"]), bytes: row["bytes"] as Uint8Array };
    },

    getSettings(): SiteSettings {
      const row = db.prepare("SELECT value FROM settings WHERE key = 'siteName'").get() as
        Row | undefined;
      return { siteName: str(row?.["value"]) ?? process.env["KAARYA_SITE_NAME"] ?? "Our site" };
    },

    saveSettings(settings: SiteSettings, actor: string) {
      transaction(db, () => {
        db.prepare(
          "INSERT INTO settings (key, value) VALUES ('siteName', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        ).run(settings.siteName);
        logEvent("settings.saved", null, actor, settings);
      });
    },

    /** A brand-new log starts with the demonstration updates so the board is never blank. */
    seedIfEmpty() {
      const row = db.prepare("SELECT COUNT(*) AS count FROM events").get() as Row;
      if (Number(row["count"]) === 0) repository.restoreDemo("Kaarya");
    },
  };
  return repository;
}

export type Repository = ReturnType<typeof createRepository>;

const GLOBAL_KEY = Symbol.for("kaarya.repository");

/** One repository per server process, kept across dev-server module reloads. */
export function getRepository(): Repository {
  const holder = globalThis as unknown as Record<symbol, Repository | undefined>;
  const existing = holder[GLOBAL_KEY];
  if (existing) return existing;
  const dir = process.env["KAARYA_DATA_DIR"] ?? path.resolve(process.cwd(), ".data");
  const repository = createRepository(openDatabase(path.join(dir, "kaarya.db")));
  repository.seedIfEmpty();
  holder[GLOBAL_KEY] = repository;
  return repository;
}
