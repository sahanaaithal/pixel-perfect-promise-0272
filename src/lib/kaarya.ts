import {
  analyzeTranscript,
  extractMaterial,
  formatEnglishCategory,
  type AnalyzedSegment,
} from "./classify";
import { MATERIALS, UNITS } from "./lexicon";
import {
  UPDATE_CATEGORIES,
  isUpdateCategory,
  isUpdateLanguage,
  type CategorizedUpdate,
  type ItemStatus,
  type PhotoRef,
  type SiteUpdate,
  type UpdateCategory,
  type UpdateItem,
  type UpdateLanguage,
} from "./types";

export * from "./types";
export { analyzeTranscript, categorizeTranscript } from "./classify";

export const CATEGORY_LABELS: Record<UpdateCategory, string> = {
  completed: "Completed work",
  materials: "Materials required",
  pending: "Pending tasks",
  issues: "Site issues",
};

export const MAX_UPDATE_PHOTOS = 5;
export const LEGACY_STORAGE_KEY = "kaarya.site-updates.v1";

export const LANGUAGE_TAG: Record<UpdateLanguage, "kn" | "hi" | "en"> = {
  "kn-IN": "kn",
  "hi-IN": "hi",
  "en-IN": "en",
};

export function getLanguageLabel(language: UpdateLanguage) {
  if (language === "kn-IN") return "ಕನ್ನಡ";
  if (language === "hi-IN") return "हिन्दी";
  return "English";
}

export function newId(prefix = "") {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}${random}`;
}

/* ------------------------------------------------------------------ items */

/** A worker's manual correction, keyed by the segment's text so it survives re-analysis. */
export interface ItemOverride {
  text: string;
  category: UpdateCategory | null | "discard";
}

export function overrideKey(text: string) {
  return text.normalize("NFC").replace(/\s+/gu, " ").trim().toLowerCase();
}

export function applyOverrides(segments: AnalyzedSegment[], overrides: ItemOverride[] = []) {
  const byText = new Map(
    overrides.map((override) => [overrideKey(override.text), override.category]),
  );
  return segments.flatMap((segment) => {
    const override = byText.get(overrideKey(segment.text));
    if (override === "discard") return [];
    if (override === undefined) return [{ segment, manual: false }];
    return [{ segment: { ...segment, category: override }, manual: true }];
  });
}

export function itemsFromTranscript(
  updateId: string,
  transcript: string,
  language: UpdateLanguage,
  overrides: ItemOverride[] = [],
): UpdateItem[] {
  return applyOverrides(analyzeTranscript(transcript, language), overrides).map(
    ({ segment, manual }, index) => {
      const { category, text } = segment;
      // A hand-moved item gets the summary and quantity its new category calls for.
      const summary =
        language === "en-IN" && category
          ? manual
            ? formatEnglishCategory(text, category)
            : segment.summary
          : undefined;
      const material =
        category === "materials" ? (segment.material ?? extractMaterial(text)) : undefined;
      return {
        id: `${updateId}-i${index + 1}`,
        category,
        text,
        ...(summary ? { summary } : {}),
        ...(material ? { material } : {}),
        urgent: category === "issues" && segment.urgent,
        manual,
        status: "open" as const,
      };
    },
  );
}

export interface NewUpdateInput {
  id?: string;
  transcript: string;
  language: UpdateLanguage;
  worker: string;
  photos?: PhotoRef[];
  overrides?: ItemOverride[];
  createdAt?: string;
  isDemo?: boolean;
}

export function createUpdate(input: NewUpdateInput): SiteUpdate {
  const id = input.id ?? newId("u-");
  const transcript = input.transcript.trim();
  return {
    id,
    createdAt: input.createdAt ?? new Date().toISOString(),
    language: input.language,
    transcript,
    worker: input.worker.trim() || "Site worker",
    isDemo: input.isDemo ?? false,
    items: itemsFromTranscript(id, transcript, input.language, input.overrides),
    photos: input.photos ?? [],
  };
}

export function categoriesOf(update: SiteUpdate): CategorizedUpdate {
  const categories: CategorizedUpdate = { completed: [], materials: [], pending: [], issues: [] };
  for (const item of update.items) {
    if (item.category) categories[item.category].push(item.summary ?? item.text);
  }
  return categories;
}

export function getCategoryCount(updates: SiteUpdate[], category: UpdateCategory) {
  return updates.reduce(
    (total, update) => total + update.items.filter((item) => item.category === category).length,
    0,
  );
}

/* --------------------------------------------------------------- statuses */

export const STATUS_FLOW: Record<UpdateCategory, ItemStatus[]> = {
  completed: ["open"],
  materials: ["open", "ordered", "delivered"],
  pending: ["open", "done"],
  issues: ["open", "resolved"],
};

export function nextStatus(category: UpdateCategory, status: ItemStatus): ItemStatus | undefined {
  const flow = STATUS_FLOW[category];
  const index = flow.indexOf(status);
  return index >= 0 ? flow[index + 1] : undefined;
}

export function isClosed(item: UpdateItem) {
  return item.status === "delivered" || item.status === "done" || item.status === "resolved";
}

/* ------------------------------------------------------------------ dates */

/** Calendar date (YYYY-MM-DD) of an instant in the viewer's or the given time zone. */
export function localDateKey(value: string | Date, timeZone?: string) {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

export function shiftDateKey(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days));
  return shifted.toISOString().slice(0, 10);
}

export function updatesOn(updates: SiteUpdate[], dateKey: string, timeZone?: string) {
  return updates.filter((update) => localDateKey(update.createdAt, timeZone) === dateKey);
}

export interface DayActivity {
  dateKey: string;
  count: number;
  categories: Record<UpdateCategory, number>;
}

export function activityByDay(
  updates: SiteUpdate[],
  endKey: string,
  days = 14,
  timeZone?: string,
): DayActivity[] {
  const byKey = new Map<string, DayActivity>();
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const dateKey = shiftDateKey(endKey, -offset);
    byKey.set(dateKey, {
      dateKey,
      count: 0,
      categories: { completed: 0, materials: 0, pending: 0, issues: 0 },
    });
  }
  for (const update of updates) {
    const day = byKey.get(localDateKey(update.createdAt, timeZone));
    if (!day) continue;
    day.count += 1;
    for (const item of update.items) if (item.category) day.categories[item.category] += 1;
  }
  return Array.from(byKey.values());
}

/* --------------------------------------------------------------- reports */

export interface ItemWithSource extends UpdateItem {
  updateId: string;
  worker: string;
  language: UpdateLanguage;
  createdAt: string;
}

function withSource(update: SiteUpdate, item: UpdateItem): ItemWithSource {
  return {
    ...item,
    updateId: update.id,
    worker: update.worker,
    language: update.language,
    createdAt: update.createdAt,
  };
}

export function getDailyReport(updates: SiteUpdate[], dateKey: string, timeZone?: string) {
  const daily = updatesOn(updates, dateKey, timeZone);
  return UPDATE_CATEGORIES.map((category) => ({
    category,
    label: CATEGORY_LABELS[category],
    items: daily.flatMap((update) =>
      update.items
        .filter((item) => item.category === category)
        .map((item) => withSource(update, item)),
    ),
  }));
}

export interface MaterialGroup {
  id: string;
  key: string;
  unit: string;
  status: "open" | "ordered" | "delivered";
  totalQty: number;
  /** Requests where nobody said how much. */
  unknownQty: number;
  requests: ItemWithSource[];
  latestAt: string;
  statusAt?: string;
}

const MATERIAL_STATUS_ORDER = { open: 0, ordered: 1, delivered: 2 } as const;

export function aggregateMaterials(updates: SiteUpdate[]): MaterialGroup[] {
  const groups = new Map<string, MaterialGroup>();
  for (const update of updates) {
    for (const item of update.items) {
      if (item.category !== "materials") continue;
      const status =
        item.status === "ordered" || item.status === "delivered" ? item.status : "open";
      const key = item.material?.key ?? "other";
      const unit = item.material?.unit ?? "nos";
      // Unrecognised materials are listed one by one rather than lumped together.
      const id = key === "other" ? `other|${item.id}|${status}` : `${key}|${unit}|${status}`;
      const group =
        groups.get(id) ??
        ({
          id,
          key,
          unit,
          status,
          totalQty: 0,
          unknownQty: 0,
          requests: [],
          latestAt: update.createdAt,
        } as MaterialGroup);
      if (item.material?.qty !== undefined) group.totalQty += item.material.qty;
      else group.unknownQty += 1;
      group.requests.push(withSource(update, item));
      if (update.createdAt > group.latestAt) group.latestAt = update.createdAt;
      if (item.statusAt && (!group.statusAt || item.statusAt > group.statusAt))
        group.statusAt = item.statusAt;
      groups.set(id, group);
    }
  }
  return Array.from(groups.values()).sort(
    (a, b) =>
      MATERIAL_STATUS_ORDER[a.status] - MATERIAL_STATUS_ORDER[b.status] ||
      b.latestAt.localeCompare(a.latestAt),
  );
}

export function openIssues(updates: SiteUpdate[]) {
  return updates
    .flatMap((update) =>
      update.items
        .filter((item) => item.category === "issues" && item.status !== "resolved")
        .map((item) => withSource(update, item)),
    )
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.createdAt.localeCompare(b.createdAt));
}

export function pendingTasks(updates: SiteUpdate[]) {
  return updates
    .flatMap((update) =>
      update.items
        .filter((item) => item.category === "pending" && item.status !== "done")
        .map((item) => withSource(update, item)),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function materialLabel(key: string, language: UpdateLanguage = "en-IN") {
  return MATERIALS.find((material) => material.key === key)?.label[language] ?? null;
}

export function unitLabel(unit: string, language: UpdateLanguage = "en-IN") {
  return UNITS.find((entry) => entry.key === unit)?.label[language] ?? unit;
}

export function formatQuantity(qty: number) {
  return new Intl.NumberFormat("en-IN").format(qty);
}

function timeOf(iso: string, timeZone?: string) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso));
}

export function formatLongDate(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) return dateKey;
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

/** Plain-text daily report for WhatsApp and the download button. */
export function buildReportText(
  updates: SiteUpdate[],
  dateKey: string,
  siteName: string,
  timeZone?: string,
) {
  const daily = updatesOn(updates, dateKey, timeZone).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
  const lines = [
    `*${siteName}* — site report`,
    formatLongDate(dateKey),
    `${daily.length} updates received`,
  ];

  const section = (title: string, items: string[]) => {
    lines.push("", `*${title}* (${items.length})`);
    lines.push(...(items.length ? items.map((item) => `• ${item}`) : ["• None"]));
  };

  const report = getDailyReport(updates, dateKey, timeZone);
  const describe = (item: ItemWithSource) => {
    const label = item.material ? materialLabel(item.material.key) : null;
    const quantity =
      item.material?.qty !== undefined
        ? `${formatQuantity(item.material.qty)} ${unitLabel(item.material.unit)} `
        : "";
    const head = label
      ? `${label}, ${quantity.trim()}`.replace(/, $/u, "")
      : (item.summary ?? item.text);
    const status = item.status === "open" ? "" : ` [${item.status}]`;
    const urgent = item.urgent ? "URGENT: " : "";
    return `${urgent}${head}${label && item.summary === undefined ? ` — "${item.text}"` : ""} (${item.worker}, ${timeOf(item.createdAt, timeZone)})${status}`;
  };

  for (const entry of report) section(entry.label, entry.items.map(describe));

  lines.push("", "*Worker updates*");
  for (const update of daily) {
    lines.push(`• ${timeOf(update.createdAt, timeZone)} ${update.worker}: "${update.transcript}"`);
  }
  return lines.join("\n");
}

export function getPhotoCapacity(currentCount: number, requestedCount: number) {
  const remaining = Math.max(0, MAX_UPDATE_PHOTOS - currentCount);
  const allowedCount = Math.min(remaining, Math.max(0, requestedCount));
  return { allowedCount, rejectedCount: Math.max(0, requestedCount - allowedCount) };
}

/* ------------------------------------------------------------------ demo */

interface DemoSpec {
  minutesAgo: number;
  language: UpdateLanguage;
  worker: string;
  transcript: string;
  statuses?: Array<{ category: UpdateCategory; status: ItemStatus; minutesAgo: number }>;
}

const DAY = 24 * 60;

const DEMO_SPECS: DemoSpec[] = [
  {
    minutesAgo: 25,
    language: "hi-IN",
    worker: "Imran",
    transcript: "तीसरी मंज़िल की मचान ढीली है, खतरा है।",
  },
  {
    minutesAgo: 70,
    language: "en-IN",
    worker: "Ravi Kumar",
    transcript:
      "Today we completed brickwork for two rooms. We need 15 more cement bags. Electrical work is still pending.",
  },
  {
    minutesAgo: 145,
    language: "kn-IN",
    worker: "Manjunath",
    transcript:
      "ಇಂದು ಎರಡು ಕೊಠಡಿಗಳ ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ. ಇನ್ನೂ 15 ಸಿಮೆಂಟ್ ಚೀಲಗಳು ಬೇಕು. ವಿದ್ಯುತ್ ಕೆಲಸ ಬಾಕಿ ಇದೆ.",
  },
  {
    minutesAgo: 220,
    language: "hi-IN",
    worker: "Suresh Yadav",
    transcript:
      "आज दो कमरों की ईंट का काम पूरा किया। 15 सीमेंट की बोरियां और चाहिए। बिजली का काम अभी बाकी है।",
  },
  {
    minutesAgo: 295,
    language: "en-IN",
    worker: "Salim Khan",
    transcript: "The north wall plaster is finished. There is a water leak near the storage area.",
  },
  {
    minutesAgo: DAY + 180,
    language: "en-IN",
    worker: "Ravi Kumar",
    transcript:
      "Shuttering for the staircase is finished. We need 2000 bricks for the second floor.",
    statuses: [{ category: "materials", status: "ordered", minutesAgo: DAY + 60 }],
  },
  {
    minutesAgo: 2 * DAY + 240,
    language: "en-IN",
    worker: "Salim Khan",
    transcript: "Curing of the first floor slab is done. We need 2 loads of river sand.",
    statuses: [{ category: "materials", status: "delivered", minutesAgo: 200 }],
  },
  {
    minutesAgo: 3 * DAY + 120,
    language: "kn-IN",
    worker: "Manjunath",
    transcript: "ಮೊದಲ ಮಹಡಿಯ ಕಾಲಮ್ ಕೆಲಸ ಮುಗಿದಿದೆ. ಪ್ಲಂಬಿಂಗ್ ಕೆಲಸ ಬಾಕಿ ಇದೆ.",
    statuses: [{ category: "pending", status: "done", minutesAgo: DAY + 300 }],
  },
  {
    minutesAgo: 5 * DAY + 90,
    language: "hi-IN",
    worker: "Suresh Yadav",
    transcript: "छत की सरिया बंधाई पूरी हो गई। 20 बोरी सीमेंट चाहिए।",
    statuses: [{ category: "materials", status: "delivered", minutesAgo: 4 * DAY }],
  },
];

export function createDemoUpdates(now = new Date()): SiteUpdate[] {
  return DEMO_SPECS.map((spec, index) => {
    const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString();
    const update = createUpdate({
      id: `demo-${index + 1}`,
      transcript: spec.transcript,
      language: spec.language,
      worker: spec.worker,
      createdAt: at(spec.minutesAgo),
      isDemo: true,
    });
    for (const change of spec.statuses ?? []) {
      for (const item of update.items) {
        if (item.category !== change.category) continue;
        item.status = change.status;
        item.statusAt = at(change.minutesAgo);
        item.statusBy = "Site office";
      }
    }
    return update;
  });
}

/* ---------------------------------------------------- legacy (v1) records */

export interface LegacyPhoto {
  id: string;
  name: string;
  dataUrl: string;
}

/**
 * Reads updates saved by the first, browser-only version. Each record is checked on its
 * own: a malformed one is skipped instead of discarding the whole log, and demo records
 * are left behind.
 */
export function parseLegacyUpdates(
  raw: unknown,
): Array<{ update: SiteUpdate; photos: LegacyPhoto[] }> {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((record: unknown) => {
    if (!record || typeof record !== "object") return [];
    const value = record as Record<string, unknown>;
    if (
      typeof value["id"] !== "string" ||
      typeof value["createdAt"] !== "string" ||
      Number.isNaN(Date.parse(value["createdAt"])) ||
      !isUpdateLanguage(value["language"]) ||
      typeof value["transcript"] !== "string" ||
      !value["transcript"].trim() ||
      value["isDemo"] === true
    ) {
      return [];
    }
    const photos = Array.isArray(value["photos"])
      ? (value["photos"] as unknown[]).flatMap((photo) => {
          if (!photo || typeof photo !== "object") return [];
          const p = photo as Record<string, unknown>;
          return typeof p["id"] === "string" &&
            typeof p["dataUrl"] === "string" &&
            p["dataUrl"].startsWith("data:image/")
            ? [
                {
                  id: p["id"],
                  name: typeof p["name"] === "string" ? p["name"] : "photo.jpg",
                  dataUrl: p["dataUrl"],
                },
              ]
            : [];
        })
      : [];
    const update = createUpdate({
      id: `legacy-${value["id"]}`,
      transcript: value["transcript"],
      language: value["language"],
      worker: typeof value["worker"] === "string" ? value["worker"] : "Site worker",
      createdAt: value["createdAt"],
      photos: photos.map((photo) => ({ id: photo.id, name: photo.name })),
    });
    return [{ update, photos }];
  });
}

export { isUpdateCategory, isUpdateLanguage };
