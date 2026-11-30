import {
  CATEGORY_SIGNALS,
  CLAUSE_CONTINUES,
  CLAUSE_FINAL_TOKEN,
  CLAUSE_SPLIT,
  MATERIALS,
  NEGATED_COMPLETION,
  NUMBER_MULTIPLIERS,
  NUMBER_WORDS,
  RAN_OUT,
  UNITS,
  URGENT_SIGNALS,
  WORK_NOUNS,
} from "./lexicon";
import {
  UPDATE_CATEGORIES,
  type CategorizedUpdate,
  type MaterialRef,
  type UpdateCategory,
  type UpdateLanguage,
} from "./types";

export interface AnalyzedSegment {
  /** Verbatim text of this segment (normalized digits and spacing only). */
  text: string;
  category: UpdateCategory | null;
  scores: Record<UpdateCategory, number>;
  urgent: boolean;
  material?: MaterialRef;
  summary?: string;
}

/** Ties go to the category a contractor most needs to see. */
const PRIORITY: UpdateCategory[] = ["issues", "materials", "pending", "completed"];

const DEVANAGARI_ZERO = 0x0966;
const KANNADA_ZERO = 0x0ce6;

/** NFC, ASCII digits for Devanagari and Kannada digits, tidy spaces, keep line breaks. */
export function normalizeTranscript(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[०-९]/gu, (digit) => String(digit.charCodeAt(0) - DEVANAGARI_ZERO))
    .replace(/[೦-೯]/gu, (digit) => String(digit.charCodeAt(0) - KANNADA_ZERO))
    .replace(/[^\S\n]+/gu, " ")
    .replace(/ *\n */gu, "\n")
    .trim();
}

interface Token {
  word: string;
  start: number;
  end: number;
}

/** Strip surrounding punctuation but keep Indic vowel signs (Unicode marks). */
function bareWord(raw: string) {
  return raw.replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, "");
}

function tokenize(text: string): Token[] {
  return Array.from(text.matchAll(/\S+/gu), (match) => ({
    word: bareWord(match[0]),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

/** Indices where a new segment starts, in the normalized text. */
function segmentStarts(text: string): number[] {
  const starts = new Set<number>([0]);

  for (const match of text.matchAll(/[.!?।॥]+\s+|\n+/gu)) {
    starts.add(match.index + match[0].length);
  }

  const clauseSplit = new RegExp(CLAUSE_SPLIT.source, `${CLAUSE_SPLIT.flags}g`);
  for (const match of text.matchAll(clauseSplit)) {
    const separator = match[0].search(/[,;]/u);
    if (separator >= 0) {
      starts.add(match.index + separator + 1);
    } else {
      starts.add(match.index + (match[0].length - match[0].trimStart().length));
    }
  }

  const tokens = tokenize(text);
  tokens.forEach((token, index) => {
    const next = tokens[index + 1];
    if (!next) return;
    if (CLAUSE_FINAL_TOKEN.test(token.word) && !CLAUSE_CONTINUES.test(next.word)) {
      starts.add(next.start);
    }
  });

  return Array.from(starts).sort((a, b) => a - b);
}

interface Span {
  start: number;
  end: number;
}

function spansFor(text: string): Span[] {
  const starts = segmentStarts(text);
  const spans: Span[] = [];
  starts.forEach((start, index) => {
    const end = starts[index + 1] ?? text.length;
    if (/[\p{L}\p{N}]/u.test(text.slice(start, end))) spans.push({ start, end });
  });
  return spans;
}

function hasQuantity(text: string) {
  return findQuantity(text, 0) !== undefined;
}

function isUnitOrMaterial(word: string) {
  return (
    UNITS.some((unit) => unit.re.test(word)) || MATERIALS.some((material) => material.re.test(word))
  );
}

function parseNumber(word: string): number | undefined {
  const digits = /^(\d+(?:,\d{2,3})*(?:\.\d+)?)/u.exec(word);
  if (digits?.[1]) return Number(digits[1].replace(/,/gu, ""));
  return undefined;
}

/** The quantity closest to `anchor`: digits anywhere, number words only before a unit or material. */
export function findQuantity(text: string, anchor: number): number | undefined {
  const tokens = tokenize(text);
  let best: { value: number; distance: number } | undefined;

  tokens.forEach((token, index) => {
    const next = tokens[index + 1];
    let value = parseNumber(token.word);
    if (value === undefined) {
      const word = NUMBER_WORDS[token.word.toLowerCase()];
      const afterNext = tokens[index + 2];
      const followedByQuantityWord =
        !!next &&
        (isUnitOrMaterial(next.word) ||
          (NUMBER_MULTIPLIERS[next.word.toLowerCase()] !== undefined &&
            !!afterNext &&
            isUnitOrMaterial(afterNext.word)));
      if (word !== undefined && followedByQuantityWord) value = word;
    }
    if (value === undefined || Number.isNaN(value)) return;

    const multiplier = next ? NUMBER_MULTIPLIERS[next.word.toLowerCase()] : undefined;
    if (multiplier && multiplier > value) value *= multiplier;

    const distance = Math.abs(token.start - anchor);
    if (!best || distance < best.distance) best = { value, distance };
  });

  return best?.value;
}

export function extractMaterial(text: string): MaterialRef | undefined {
  let material: { key: string; unit: string; index: number } | undefined;
  for (const entry of MATERIALS) {
    const match = entry.re.exec(text);
    if (match && (!material || match.index < material.index)) {
      material = { key: entry.key, unit: entry.unit, index: match.index };
    }
  }

  let unit: { key: string; index: number } | undefined;
  for (const entry of UNITS) {
    const match = entry.re.exec(text);
    if (match && (!unit || match.index < unit.index)) unit = { key: entry.key, index: match.index };
  }

  const anchor = material?.index ?? unit?.index ?? 0;
  const qty = findQuantity(text, anchor);
  if (!material && qty === undefined) return undefined;

  return {
    key: material?.key ?? "other",
    unit: unit?.key ?? material?.unit ?? "nos",
    ...(qty === undefined ? {} : { qty }),
  };
}

function emptyScores(): Record<UpdateCategory, number> {
  return { completed: 0, materials: 0, pending: 0, issues: 0 };
}

export function scoreSegment(text: string) {
  const scores = emptyScores();
  for (const category of UPDATE_CATEGORIES) {
    for (const signal of CATEGORY_SIGNALS[category]) {
      if (signal.re.test(text)) scores[category] += signal.weight;
    }
  }

  const nouns = MATERIALS.filter((material) => material.re.test(text)).length;
  if (nouns > 0) {
    scores.materials += Math.min(2, nouns);
    if (hasQuantity(text)) scores.materials += 1;
  }

  const negated = scores.completed > 0 && NEGATED_COMPLETION.some((re) => re.test(text));
  if (negated) {
    scores.completed = 0;
    scores.pending += 4;
  }

  const ranOut =
    nouns > 0 && RAN_OUT.some((re) => re.test(text)) && !WORK_NOUNS.some((re) => re.test(text));
  if (ranOut) {
    scores.materials += 4;
    scores.completed = Math.max(0, scores.completed - 3);
  }

  const urgent = URGENT_SIGNALS.some((re) => re.test(text));
  if (urgent) scores.issues += 2;

  let category: UpdateCategory | null = null;
  for (const candidate of PRIORITY) {
    if (scores[candidate] > 0 && (!category || scores[candidate] > scores[category])) {
      category = candidate;
    }
  }

  return { scores, urgent, category };
}

function titleCase(value: string) {
  return value.length > 0 ? `${value[0]?.toLocaleUpperCase()}${value.slice(1)}` : value;
}

/** Short English phrasing for the contractor's report. Other languages stay verbatim. */
export function formatEnglishCategory(sentence: string, category: UpdateCategory) {
  if (category === "completed") {
    const roomWork = sentence.match(
      /(?:today\s+)?we\s+(?:have\s+)?(?:completed|finished)\s+(.+?)\s+(?:for|in)\s+(\w+)\s+(rooms?|floors?|walls?|flats?)/iu,
    );
    if (roomWork?.[1] && roomWork[2] && roomWork[3]) {
      return `${titleCase(roomWork[1])} completed in ${roomWork[2]} ${roomWork[3]}.`;
    }
  }

  if (category === "materials") {
    const needed = sentence.match(/(?:we\s+)?(?:need|require|want)\s+(.+?)[.!?]?$/iu);
    if (needed?.[1]) {
      const cleanItems = needed[1]
        .replace(/\bmore\b/giu, "")
        .replace(/\s+/gu, " ")
        .trim();
      return titleCase(cleanItems).replace(/[.!?]+$/u, "");
    }
  }

  if (category === "pending") {
    const pending = sentence.match(/^(.+?)\s+(?:is\s+|are\s+)?(?:still\s+)?pending[.!?]?$/iu);
    if (pending?.[1]) return titleCase(pending[1].trim()).replace(/[.!?]+$/u, "");
  }

  return titleCase(
    sentence.replace(/^(?:(?:today|so|and|also|then|okay|ok|sir)[,\s]+)+/iu, "").trim(),
  );
}

export function analyzeTranscript(transcript: string, language: UpdateLanguage): AnalyzedSegment[] {
  const text = normalizeTranscript(transcript);
  if (!text) return [];

  const scored = spansFor(text).map((span) => ({
    span,
    ...scoreSegment(text.slice(span.start, span.end)),
  }));

  // Fold two-word fragments ("खतरा है", "also sand") into their neighbour when they add
  // nothing of their own, so one spoken thought stays one item.
  const merged: Span[] = [];
  const mergedCategory: Array<UpdateCategory | null> = [];
  scored.forEach((piece, index) => {
    const words = tokenize(text.slice(piece.span.start, piece.span.end)).length;
    const previous = merged.length - 1;
    const fragment = words <= 2;
    if (
      fragment &&
      previous >= 0 &&
      (piece.category === null || piece.category === mergedCategory[previous])
    ) {
      const target = merged[previous];
      if (target) target.end = piece.span.end;
      return;
    }
    const next = scored[index + 1];
    if (fragment && previous < 0 && piece.category === null && next) {
      next.span.start = piece.span.start;
      return;
    }
    merged.push({ ...piece.span });
    mergedCategory.push(piece.category);
  });

  return merged.map((span) => {
    const segment = text.slice(span.start, span.end).trim();
    const { scores, urgent, category } = scoreSegment(segment);
    const material = category === "materials" ? extractMaterial(segment) : undefined;
    const summary =
      language === "en-IN" && category ? formatEnglishCategory(segment, category) : undefined;
    return {
      text: segment,
      category,
      scores,
      urgent: category === "issues" && urgent,
      ...(material ? { material } : {}),
      ...(summary ? { summary } : {}),
    };
  });
}

/** The original four-list shape, still used by reports and older callers. */
export function categorizeTranscript(
  transcript: string,
  language: UpdateLanguage,
): CategorizedUpdate {
  const categories: CategorizedUpdate = { completed: [], materials: [], pending: [], issues: [] };
  for (const segment of analyzeTranscript(transcript, language)) {
    if (segment.category) categories[segment.category].push(segment.summary ?? segment.text);
  }
  return categories;
}
