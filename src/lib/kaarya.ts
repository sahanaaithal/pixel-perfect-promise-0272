export const UPDATE_CATEGORIES = ["completed", "materials", "pending", "issues"] as const;

export type UpdateCategory = (typeof UPDATE_CATEGORIES)[number];
export type UpdateLanguage = "kn-IN" | "hi-IN" | "en-IN";

export const CATEGORY_LABELS: Record<UpdateCategory, string> = {
  completed: "Completed work",
  materials: "Materials required",
  pending: "Pending tasks",
  issues: "Site issues",
};

export type CategorizedUpdate = Record<UpdateCategory, string[]>;

export interface SiteUpdate {
  id: string;
  createdAt: string;
  language: UpdateLanguage;
  transcript: string;
  categories: CategorizedUpdate;
  worker: string;
  isDemo: boolean;
  photos: PhotoAttachment[];
}

export const STORAGE_KEY = "kaarya.site-updates.v1";
export const MAX_UPDATE_PHOTOS = 5;

export interface PhotoAttachment {
  id: string;
  name: string;
  dataUrl: string;
}

const MATCHERS: Record<UpdateCategory, RegExp> = {
  completed:
    /(?:\b(completed|finished|done|installed|laid|built|painted|fixed|repaired)\b|ಮುಗಿ|ಪೂರ್ಣ|ಕಟ್ಟಿದೆ|ಮಾಡಿದೆ|पूरा|किया|बना|लगाया|खत्म)/iu,
  materials:
    /(?:\b(need|needs|required|require|short of|more|cement|sand|brick|bricks|bag|bags|pipe|pipes|wire|wires)\b|ಮತ್ತಷ್ಟು|ಬೇಕು|ಸಿಮೆಂಟ್|ಮರಳು|ಇಟ್ಟಿಗೆ|चाहिए|आवश्यक|सीमेंट|रेत|ईंट|तार|बैग)/iu,
  pending:
    /(?:\b(pending|still|remain|remaining|unfinished|not done)\b|ಬಾಕಿ|ಇನ್ನೂ|ಉಳಿದಿದೆ|बाकी|अधूरा|अभी बाकी)/iu,
  issues:
    /(?:\b(problem|issue|blocked|delay|leak|broken|crack|unsafe)\b|ಅಡಚಣೆ|ಸಮಸ್ಯೆ|ಸೋರಿಕೆ|ತೊಂದರೆ|दिक्कत|समस्या|रिसाव|टूटा|खराब)/iu,
};

function sentenceCategory(sentence: string): UpdateCategory | undefined {
  if (MATCHERS.issues.test(sentence)) return "issues";
  if (MATCHERS.materials.test(sentence)) return "materials";
  if (MATCHERS.pending.test(sentence)) return "pending";
  if (MATCHERS.completed.test(sentence)) return "completed";
  return undefined;
}

function titleCase(value: string) {
  return value.length > 0 ? `${value[0]?.toLocaleUpperCase()}${value.slice(1)}` : value;
}

function formatEnglishCategory(sentence: string, category: UpdateCategory) {
  if (category === "completed") {
    const roomWork = sentence.match(
      /(?:today\s+)?we\s+completed\s+(.+?)\s+for\s+(two|\d+)\s+(rooms?)/iu,
    );
    if (roomWork?.[1] && roomWork[2] && roomWork[3]) {
      return `${titleCase(roomWork[1])} completed in ${roomWork[2]} ${roomWork[3]}.`;
    }
  }

  if (category === "materials") {
    const needed = sentence.match(/(?:we\s+)?need\s+(.+?)[.!?]?$/iu);
    if (needed?.[1]) {
      const cleanItems = needed[1].replace(/\bmore\b/giu, "").replace(/\s+/gu, " ").trim();
      return titleCase(cleanItems).replace(/[.!?]+$/u, "");
    }
  }

  if (category === "pending") {
    const pending = sentence.match(/^(.+?)\s+(?:is\s+)?(?:still\s+)?pending[.!?]?$/iu);
    if (pending?.[1]) return titleCase(pending[1].trim()).replace(/[.!?]+$/u, "");
  }

  return sentence.trim();
}

export function categorizeTranscript(transcript: string, language: UpdateLanguage): CategorizedUpdate {
  const categories: CategorizedUpdate = {
    completed: [],
    materials: [],
    pending: [],
    issues: [],
  };

  const sentences = transcript
    .split(/(?<=[.!?।])\s+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  for (const sentence of sentences) {
    const category = sentenceCategory(sentence);
    if (!category) continue;
    const value = language === "en-IN" ? formatEnglishCategory(sentence, category) : sentence;
    categories[category].push(value);
  }

  return categories;
}

export function createDemoUpdates(now = new Date()): SiteUpdate[] {
  const examples: Array<Pick<SiteUpdate, "language" | "transcript" | "worker">> = [
    {
      language: "en-IN",
      worker: "Ravi Kumar",
      transcript:
        "Today we completed brickwork for two rooms. We need 15 more cement bags. Electrical work is still pending.",
    },
    {
      language: "kn-IN",
      worker: "Manjunath",
      transcript: "ಇಂದು ಎರಡು ಕೊಠಡಿಗಳ ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ. ಇನ್ನೂ 15 ಸಿಮೆಂಟ್ ಚೀಲಗಳು ಬೇಕು. ವಿದ್ಯುತ್ ಕೆಲಸ ಬಾಕಿ ಇದೆ.",
    },
    {
      language: "hi-IN",
      worker: "Suresh Yadav",
      transcript: "आज दो कमरों की ईंट का काम पूरा किया। 15 सीमेंट की बोरियां और चाहिए। बिजली का काम अभी बाकी है।",
    },
    {
      language: "en-IN",
      worker: "Salim Khan",
      transcript: "The north wall plaster is finished. There is a water leak near the storage area.",
    },
  ];

  return examples.map((example, index) => {
    const createdAt = new Date(now.getTime() - index * 75 * 60 * 1000).toISOString();
    return {
      ...example,
      id: `demo-${index + 1}`,
      createdAt,
      categories: categorizeTranscript(example.transcript, example.language),
      isDemo: true,
      photos: [],
    };
  });
}

function isUpdate(value: unknown): value is SiteUpdate {
  if (!value || typeof value !== "object") return false;
  const update = value as Partial<SiteUpdate>;
  const validPhotos = (photo: unknown): photo is PhotoAttachment => {
    if (!photo || typeof photo !== "object") return false;
    const attachment = photo as Partial<PhotoAttachment>;
    return typeof attachment.id === "string" && typeof attachment.name === "string" &&
      typeof attachment.dataUrl === "string" && attachment.dataUrl.startsWith("data:image/");
  };
  return (
    typeof update.id === "string" &&
    typeof update.createdAt === "string" &&
    (update.language === "kn-IN" || update.language === "hi-IN" || update.language === "en-IN") &&
    typeof update.transcript === "string" &&
    typeof update.worker === "string" &&
    typeof update.isDemo === "boolean" &&
    (update.photos === undefined || (Array.isArray(update.photos) && update.photos.every(validPhotos))) &&
    !!update.categories &&
    UPDATE_CATEGORIES.every((category) => Array.isArray(update.categories?.[category]))
  );
}

export function readStoredUpdates(): SiteUpdate[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDemoUpdates();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(isUpdate)) return createDemoUpdates();
    return parsed.map((update: SiteUpdate) => ({ ...update, photos: update.photos ?? [] }));
  } catch {
    return createDemoUpdates();
  }
}

export function saveStoredUpdates(updates: SiteUpdate[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updates));
    return true;
  } catch {
    return false;
  }
}

export function createUpdate(
  transcript: string,
  language: UpdateLanguage,
  photos: PhotoAttachment[] = [],
): SiteUpdate {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    language,
    transcript: transcript.trim(),
    categories: categorizeTranscript(transcript, language),
    worker: "Site worker",
    isDemo: false,
    photos,
  };
}

export function getPhotoCapacity(currentCount: number, requestedCount: number) {
  const remaining = Math.max(0, MAX_UPDATE_PHOTOS - currentCount);
  const allowedCount = Math.min(remaining, Math.max(0, requestedCount));
  return { allowedCount, rejectedCount: Math.max(0, requestedCount - allowedCount) };
}

export function getCategoryCount(updates: SiteUpdate[], category: UpdateCategory) {
  return updates.reduce((total, update) => total + update.categories[category].length, 0);
}

export function getLanguageLabel(language: UpdateLanguage) {
  if (language === "kn-IN") return "ಕನ್ನಡ";
  if (language === "hi-IN") return "हिन्दी";
  return "English";
}

export function getDailyReport(updates: SiteUpdate[], date: string) {
  const dailyUpdates = updates.filter((update) => update.createdAt.slice(0, 10) === date);
  return UPDATE_CATEGORIES.map((category) => {
    const items = dailyUpdates.flatMap((update) => update.categories[category]);
    return { category, label: CATEGORY_LABELS[category], items };
  });
}
