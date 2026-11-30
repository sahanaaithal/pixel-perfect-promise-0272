import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createStore, del, entries, set, type UseStore } from "idb-keyval";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import {
  changeStatus,
  deleteUpdate,
  fetchLog,
  manageDemo,
  moveItem,
  saveSiteSettings,
  submitUpdate,
  unlockSite,
  type UpdatePayload,
} from "@/lib/api";

import {
  LEGACY_STORAGE_KEY,
  createUpdate,
  parseLegacyUpdates,
  type ItemOverride,
  type ItemStatus,
  type SiteUpdate,
  type UpdateCategory,
  type UpdateLanguage,
} from "./kaarya";
import { dataUrlToBlob, type PreparedPhoto } from "./photos";

export const LOG_KEY = ["site-log"] as const;
type LogResult = Awaited<ReturnType<typeof fetchLog>>;
type OpenLog = Extract<LogResult, { locked: false }>;

export type Connection = "connecting" | "live" | "polling" | "offline";

export interface OutboxEntry {
  id: string;
  payload: UpdatePayload;
  photos: Array<Pick<PreparedPhoto, "id" | "name" | "width" | "height" | "blob">>;
  queuedAt: string;
  attempts: number;
  error?: string;
}

/* ------------------------------------------------------------- outbox */

let store: UseStore | null | undefined;
const memoryOutbox = new Map<string, OutboxEntry>();

function outboxStore() {
  if (store !== undefined) return store;
  try {
    store = typeof indexedDB === "undefined" ? null : createStore("kaarya", "outbox");
  } catch {
    store = null;
  }
  return store;
}

async function readOutbox(): Promise<OutboxEntry[]> {
  const db = outboxStore();
  if (!db) return Array.from(memoryOutbox.values());
  try {
    return (await entries<string, OutboxEntry>(db)).map(([, value]) => value);
  } catch {
    return Array.from(memoryOutbox.values());
  }
}

async function writeOutbox(entry: OutboxEntry) {
  memoryOutbox.set(entry.id, entry);
  const db = outboxStore();
  if (db) await set(entry.id, entry, db).catch(() => {});
}

async function removeFromOutbox(id: string) {
  memoryOutbox.delete(id);
  const db = outboxStore();
  if (db) await del(id, db).catch(() => {});
}

function isNetworkFailure(error: unknown) {
  return (
    (typeof navigator !== "undefined" && !navigator.onLine) ||
    error instanceof TypeError ||
    (error instanceof Error && /fetch|network|load failed/iu.test(error.message))
  );
}

async function sendEntry(entry: OutboxEntry) {
  const form = new FormData();
  form.set("payload", JSON.stringify(entry.payload));
  for (const photo of entry.photos) form.append("photo", photo.blob, photo.name);
  return submitUpdate({ data: form });
}

/* ----------------------------------------------------------- context */

interface SyncValue {
  connection: Connection;
  outbox: OutboxEntry[];
  /** Saves the update on this device first, then tries to send it. */
  queueUpdate: (input: {
    transcript: string;
    language: UpdateLanguage;
    worker: string;
    overrides: ItemOverride[];
    photos: PreparedPhoto[];
  }) => Promise<"sent" | "queued" | "failed">;
  photoUrl: (photoId: string) => string;
}

const SyncContext = createContext<SyncValue | null>(null);

export function useSync() {
  const value = useContext(SyncContext);
  if (!value) throw new Error("useSync needs <SyncProvider>");
  return value;
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [connection, setConnection] = useState<Connection>("connecting");
  const [outbox, setOutbox] = useState<OutboxEntry[]>([]);
  const flushing = useRef(false);
  const localPhotoUrls = useRef(new Map<string, string>());

  const refreshOutbox = useCallback(async () => {
    const current = await readOutbox();
    setOutbox(current.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt)));
    return current;
  }, []);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    let sentAny = false;
    try {
      for (const entry of await readOutbox()) {
        if (entry.error) continue;
        try {
          await sendEntry(entry);
          await removeFromOutbox(entry.id);
          sentAny = true;
        } catch (error) {
          if (isNetworkFailure(error)) break;
          await writeOutbox({
            ...entry,
            attempts: entry.attempts + 1,
            error: error instanceof Error ? error.message : "Rejected by the server",
          });
        }
      }
    } finally {
      flushing.current = false;
      await refreshOutbox();
      if (sentAny) void queryClient.invalidateQueries({ queryKey: LOG_KEY });
    }
  }, [queryClient, refreshOutbox]);

  // Live version stream, with polling while it is down.
  useEffect(() => {
    let source: EventSource | null = null;
    let retry: number | undefined;
    const connect = () => {
      source = new EventSource("/api/events");
      source.addEventListener("version", (event) => {
        setConnection("live");
        const version = Number((event as MessageEvent<string>).data);
        const cached = queryClient.getQueryData<LogResult>(LOG_KEY);
        if (!cached || cached.locked || cached.version !== version) {
          void queryClient.invalidateQueries({ queryKey: LOG_KEY });
        }
      });
      source.onerror = () => {
        setConnection(navigator.onLine ? "polling" : "offline");
        if (source?.readyState === EventSource.CLOSED) {
          source = null;
          retry = window.setTimeout(connect, 5_000);
        }
      };
    };
    connect();
    return () => {
      window.clearTimeout(retry);
      source?.close();
    };
  }, [queryClient]);

  // Outbox: load, migrate the old browser-only log once, send whenever the network returns.
  useEffect(() => {
    void (async () => {
      try {
        const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
        if (raw) {
          for (const { update, photos } of parseLegacyUpdates(JSON.parse(raw))) {
            const blobs = await Promise.all(
              photos.map(async (photo) => ({
                id:
                  photo.id.replace(/[^A-Za-z0-9_-]/gu, "") ||
                  `p-${Math.random().toString(36).slice(2)}`,
                name: photo.name,
                blob: await dataUrlToBlob(photo.dataUrl),
                width: 0,
                height: 0,
              })),
            );
            await writeOutbox({
              id: update.id,
              payload: {
                id: update.id.replace(/[^A-Za-z0-9_-]/gu, "-").slice(0, 120),
                createdAt: update.createdAt,
                language: update.language,
                transcript: update.transcript,
                worker: update.worker,
                overrides: [],
                photos: blobs.map(({ id, name }) => ({ id, name })),
              },
              photos: blobs,
              queuedAt: new Date().toISOString(),
              attempts: 0,
            });
          }
          window.localStorage.removeItem(LEGACY_STORAGE_KEY);
        }
      } catch {
        // An unreadable old log is left in place rather than lost.
      }
      await refreshOutbox();
      await flush();
    })();

    const online = () => {
      setConnection("connecting");
      void flush();
    };
    const offline = () => setConnection("offline");
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    const timer = window.setInterval(() => void flush(), 30_000);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      window.clearInterval(timer);
    };
  }, [flush, refreshOutbox]);

  useEffect(
    () => () => {
      for (const url of localPhotoUrls.current.values()) URL.revokeObjectURL(url);
    },
    [],
  );

  const queueUpdate = useCallback<SyncValue["queueUpdate"]>(
    async (input) => {
      const id = `u-${crypto.randomUUID()}`;
      const entry: OutboxEntry = {
        id,
        payload: {
          id,
          createdAt: new Date().toISOString(),
          language: input.language,
          transcript: input.transcript,
          worker: input.worker,
          overrides: input.overrides,
          photos: input.photos.map(({ id: photoId, name, width, height }) => ({
            id: photoId,
            name,
            width,
            height,
          })),
        },
        photos: input.photos.map(({ id: photoId, name, width, height, blob }) => ({
          id: photoId,
          name,
          width,
          height,
          blob,
        })),
        queuedAt: new Date().toISOString(),
        attempts: 0,
      };
      await writeOutbox(entry);
      await refreshOutbox();
      try {
        await sendEntry(entry);
        await removeFromOutbox(id);
        await refreshOutbox();
        await queryClient.invalidateQueries({ queryKey: LOG_KEY });
        return "sent";
      } catch (error) {
        if (isNetworkFailure(error)) return "queued";
        await writeOutbox({
          ...entry,
          attempts: 1,
          error: error instanceof Error ? error.message : "Rejected",
        });
        await refreshOutbox();
        return "failed";
      }
    },
    [queryClient, refreshOutbox],
  );

  const photoUrl = useCallback(
    (photoId: string) => {
      for (const entry of outbox) {
        const photo = entry.photos.find((candidate) => candidate.id === photoId);
        if (!photo) continue;
        let url = localPhotoUrls.current.get(photoId);
        if (!url) {
          url = URL.createObjectURL(photo.blob);
          localPhotoUrls.current.set(photoId, url);
        }
        return url;
      }
      return `/api/photos/${encodeURIComponent(photoId)}`;
    },
    [outbox],
  );

  const value = useMemo(
    () => ({ connection, outbox, queueUpdate, photoUrl }),
    [connection, outbox, queueUpdate, photoUrl],
  );
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

/* ------------------------------------------------------------ queries */

export interface PendingUpdate extends SiteUpdate {
  pending: true;
  failed?: string;
}

/** The server log plus anything still waiting in this device's outbox. */
export function useSiteLog() {
  const { connection, outbox } = useSync();
  const query = useQuery({
    queryKey: LOG_KEY,
    queryFn: () => fetchLog(),
    refetchInterval: connection === "live" ? false : 15_000,
    staleTime: 2_000,
  });

  const pending = useMemo<PendingUpdate[]>(
    () =>
      outbox.map((entry) => ({
        ...createUpdate({
          id: entry.payload.id,
          transcript: entry.payload.transcript,
          language: entry.payload.language,
          worker: entry.payload.worker,
          overrides: entry.payload.overrides ?? [],
          createdAt: entry.payload.createdAt,
          photos: entry.photos.map(({ id, name, width, height }) => ({ id, name, width, height })),
        }),
        pending: true as const,
        ...(entry.error ? { failed: entry.error } : {}),
      })),
    [outbox],
  );

  const data = query.data;
  const open = data && !data.locked ? data : undefined;
  const updates = useMemo(() => {
    const fromServer = open?.updates ?? [];
    const serverIds = new Set(fromServer.map((update) => update.id));
    const waiting = pending.filter((update) => !serverIds.has(update.id));
    return [...waiting, ...fromServer].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [open, pending]);

  return {
    status: query.isError
      ? ("error" as const)
      : !data
        ? ("loading" as const)
        : data.locked
          ? ("locked" as const)
          : ("ready" as const),
    updates: updates as Array<SiteUpdate | PendingUpdate>,
    settings: open?.settings ?? { siteName: "Our site" },
    refetch: query.refetch,
  };
}

export function isPending(update: SiteUpdate | PendingUpdate): update is PendingUpdate {
  return "pending" in update && update.pending;
}

/* ---------------------------------------------------------- mutations */

function patchItems(
  log: LogResult | undefined,
  change: (item: SiteUpdate["items"][number]) => SiteUpdate["items"][number],
) {
  if (!log || log.locked) return log;
  return {
    ...log,
    updates: log.updates.map((update) => ({ ...update, items: update.items.map(change) })),
  } satisfies OpenLog;
}

export function useLogActions(actor: string) {
  const queryClient = useQueryClient();

  const optimistic = <T,>(
    mutationFn: (input: T) => Promise<unknown>,
    apply: (log: LogResult | undefined, input: T) => LogResult | undefined,
    failMessage: string,
  ) =>
    ({
      mutationFn,
      onMutate: async (input: T) => {
        await queryClient.cancelQueries({ queryKey: LOG_KEY });
        const previous = queryClient.getQueryData<LogResult>(LOG_KEY);
        queryClient.setQueryData<LogResult | undefined>(LOG_KEY, (log) => apply(log, input));
        return { previous };
      },
      onError: (
        _error: unknown,
        _input: T,
        context: { previous: LogResult | undefined } | undefined,
      ) => {
        queryClient.setQueryData(LOG_KEY, context?.previous);
        toast.error(failMessage);
      },
      onSettled: () => queryClient.invalidateQueries({ queryKey: LOG_KEY }),
    }) as const;

  const setStatus = useMutation(
    optimistic(
      (input: { itemIds: string[]; status: ItemStatus }) =>
        changeStatus({ data: { ...input, by: actor } }),
      (log, input) => {
        const at = new Date().toISOString();
        const ids = new Set(input.itemIds);
        return patchItems(log, (item) =>
          ids.has(item.id)
            ? { ...item, status: input.status, statusAt: at, statusBy: actor }
            : item,
        );
      },
      "Couldn't save that change. Check the connection and try again.",
    ),
  );

  const move = useMutation(
    optimistic(
      (input: { itemId: string; category: UpdateCategory | null }) =>
        moveItem({ data: { ...input, by: actor } }),
      (log, input) =>
        patchItems(log, (item) =>
          item.id === input.itemId
            ? { ...item, category: input.category, manual: true, status: "open" }
            : item,
        ),
      "Couldn't move that item.",
    ),
  );

  const remove = useMutation(
    optimistic(
      (input: { id: string }) => deleteUpdate({ data: { ...input, by: actor } }),
      (log, input) =>
        log && !log.locked
          ? { ...log, updates: log.updates.filter((update) => update.id !== input.id) }
          : log,
      "Couldn't remove that entry.",
    ),
  );

  const demo = useMutation({
    mutationFn: (action: "remove" | "restore") => manageDemo({ data: { action, by: actor } }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LOG_KEY }),
    onError: () => toast.error("Couldn't change the demo entries."),
  });

  const rename = useMutation({
    mutationFn: (siteName: string) => saveSiteSettings({ data: { siteName, by: actor } }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LOG_KEY }),
    onError: () => toast.error("Couldn't rename the site."),
  });

  return { setStatus, move, remove, demo, rename };
}

export async function unlock(code: string) {
  const result = await unlockSite({ data: { code } });
  return result.ok;
}
