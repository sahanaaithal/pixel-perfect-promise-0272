export const UPDATE_CATEGORIES = ["completed", "materials", "pending", "issues"] as const;
export type UpdateCategory = (typeof UPDATE_CATEGORIES)[number];

export const UPDATE_LANGUAGES = ["kn-IN", "hi-IN", "en-IN"] as const;
export type UpdateLanguage = (typeof UPDATE_LANGUAGES)[number];

/** Lifecycle of a single item once the contractor acts on it. */
export type ItemStatus = "open" | "ordered" | "delivered" | "done" | "resolved";

export interface MaterialRef {
  /** Canonical material key from the lexicon, or "other" when unrecognised. */
  key: string;
  qty?: number;
  unit: string;
}

export interface UpdateItem {
  id: string;
  /** `null` means the classifier could not place it and nobody has filed it yet. */
  category: UpdateCategory | null;
  /** The sentence exactly as spoken or typed, in the worker's language. */
  text: string;
  /** Short English form, only produced for English updates. */
  summary?: string;
  material?: MaterialRef;
  urgent: boolean;
  /** True once a person moved it to a category by hand. */
  manual: boolean;
  status: ItemStatus;
  statusAt?: string;
  statusBy?: string;
}

export interface PhotoRef {
  id: string;
  name: string;
  width?: number;
  height?: number;
}

export interface SiteUpdate {
  id: string;
  createdAt: string;
  language: UpdateLanguage;
  transcript: string;
  worker: string;
  isDemo: boolean;
  items: UpdateItem[];
  photos: PhotoRef[];
}

export type CategorizedUpdate = Record<UpdateCategory, string[]>;

export function isUpdateLanguage(value: unknown): value is UpdateLanguage {
  return typeof value === "string" && (UPDATE_LANGUAGES as readonly string[]).includes(value);
}

export function isUpdateCategory(value: unknown): value is UpdateCategory {
  return typeof value === "string" && (UPDATE_CATEGORIES as readonly string[]).includes(value);
}
