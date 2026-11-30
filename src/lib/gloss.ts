import { NUMBER_WORDS } from "./lexicon";
import { materialLabel, unitLabel, formatQuantity } from "./kaarya";
import type { MaterialRef, UpdateCategory, UpdateLanguage } from "./types";

/**
 * A short English line for a Kannada or Hindi item, so a contractor who reads English can
 * follow every update. It is built from the site vocabulary below, not a general
 * translator: when nothing in the sentence is recognised it returns null and the
 * worker's own words are shown instead. The original is always kept beside it.
 */

type Kind = "thing" | "state" | "place";

interface Term {
  re: RegExp;
  en: string;
  kind: Kind;
}

const TERMS: Term[] = [
  // Kannada
  { re: /ಇಟ್ಟಿಗೆ ಕೆಲಸ/u, en: "brickwork", kind: "thing" },
  { re: /ವಿದ್ಯುತ್ ಕೆಲಸ|ಕರೆಂಟ್ ಕೆಲಸ|ವಿದ್ಯುತ್/u, en: "electrical work", kind: "thing" },
  { re: /ಪ್ಲಂಬಿಂಗ್ ಕೆಲಸ|ಪ್ಲಂಬಿಂಗ್/u, en: "plumbing", kind: "thing" },
  { re: /ಪ್ಲಾಸ್ಟರ್ ಕೆಲಸ|ಪ್ಲಾಸ್ಟರ್/u, en: "plastering", kind: "thing" },
  { re: /ಕಾಲಮ್ ಕೆಲಸ|ಕಾಲಮ್/u, en: "column work", kind: "thing" },
  { re: /ಸ್ಲ್ಯಾಬ್/u, en: "slab", kind: "thing" },
  { re: /ಟೈಲ್ಸ್|ಟೈಲ್/u, en: "tiling", kind: "thing" },
  { re: /ಬಣ್ಣ|ಪೇಂಟ್/u, en: "painting", kind: "thing" },
  { re: /ಸ್ಕ್ಯಾಫೋಲ್ಡಿಂಗ್|ಮಚಾನ/u, en: "scaffolding", kind: "thing" },
  { re: /ನೀರಿನ ಟ್ಯಾಂಕ್|ಟ್ಯಾಂಕ್/u, en: "water tank", kind: "thing" },
  { re: /ನೀರು/u, en: "water", kind: "thing" },
  { re: /ಪೈಪ್/u, en: "pipe", kind: "thing" },
  { re: /ಗೋಡೆ/u, en: "wall", kind: "thing" },
  { re: /ಮೆಟ್ಟಿಲು/u, en: "staircase", kind: "thing" },
  { re: /ಬಾಗಿಲು/u, en: "door", kind: "thing" },
  { re: /ಕಿಟಕಿ/u, en: "window", kind: "thing" },
  { re: /ಸೋರಿಕೆ|ಸೋರುತ್ತಿದೆ/u, en: "leak", kind: "state" },
  { re: /ಬಿರುಕು/u, en: "cracked", kind: "state" },
  { re: /ಸಡಿಲ/u, en: "loose", kind: "state" },
  { re: /ಮುರಿದ|ಒಡೆದ/u, en: "broken", kind: "state" },
  { re: /ಮೊದಲ ಮಹಡಿ/u, en: "first floor", kind: "place" },
  { re: /ಎರಡನೇ ಮಹಡಿ/u, en: "second floor", kind: "place" },
  { re: /ಮೂರನೇ ಮಹಡಿ/u, en: "third floor", kind: "place" },
  { re: /ಮೇಲಿನ ಮಹಡಿ/u, en: "upper floor", kind: "place" },
  { re: /ಛಾವಣಿ/u, en: "roof", kind: "place" },
  { re: /ಕೊಠಡಿ/u, en: "rooms", kind: "place" },
  { re: /ಸ್ಟೋರ್/u, en: "store", kind: "place" },
  // Hindi
  { re: /ईंट का काम|ईंट की चिनाई/u, en: "brickwork", kind: "thing" },
  { re: /बिजली का काम|बिजली|वायरिंग/u, en: "electrical work", kind: "thing" },
  { re: /प्लंबिंग/u, en: "plumbing", kind: "thing" },
  { re: /प्लास्टर/u, en: "plastering", kind: "thing" },
  { re: /सरिया बंधाई/u, en: "rebar tying", kind: "thing" },
  { re: /सरिया/u, en: "rebar", kind: "thing" },
  { re: /मचान/u, en: "scaffolding", kind: "thing" },
  { re: /पानी की टंकी|टंकी/u, en: "water tank", kind: "thing" },
  { re: /पानी/u, en: "water", kind: "thing" },
  { re: /पाइप/u, en: "pipe", kind: "thing" },
  { re: /दीवार/u, en: "wall", kind: "thing" },
  { re: /सीढ़ी/u, en: "staircase", kind: "thing" },
  { re: /टाइल/u, en: "tiling", kind: "thing" },
  { re: /पेंट|पुताई/u, en: "painting", kind: "thing" },
  { re: /लीक|रिसाव|टपक/u, en: "leaking", kind: "state" },
  { re: /दरार/u, en: "cracked", kind: "state" },
  { re: /ढीली|ढीला|ढीले/u, en: "loose", kind: "state" },
  { re: /टूट/u, en: "broken", kind: "state" },
  { re: /पहली मंज़िल|पहली मंजिल/u, en: "first floor", kind: "place" },
  { re: /दूसरी मंज़िल|दूसरी मंजिल/u, en: "second floor", kind: "place" },
  { re: /तीसरी मंज़िल|तीसरी मंजिल/u, en: "third floor", kind: "place" },
  { re: /छत/u, en: "roof", kind: "place" },
  { re: /कमरों|कमरे|कमरा/u, en: "rooms", kind: "place" },
  { re: /फर्श/u, en: "floor", kind: "place" },
];

const LEAD: Record<UpdateCategory, string> = {
  completed: "Done",
  materials: "Need",
  pending: "Still to do",
  issues: "Problem",
};

function countBefore(text: string, index: number) {
  const before = text.slice(0, index).trim().split(/\s+/u).pop() ?? "";
  const bare = before.replace(/[^\p{L}\p{M}\p{N}]/gu, "");
  if (/^\d+$/u.test(bare)) return Number(bare);
  return NUMBER_WORDS[bare];
}

function findTerms(text: string) {
  const hits: Array<{ start: number; end: number; term: Term; count?: number }> = [];
  for (const term of TERMS) {
    const match = term.re.exec(text);
    if (!match) continue;
    const start = match.index;
    const end = start + match[0].length;
    if (hits.some((hit) => start < hit.end && end > hit.start)) continue;
    if (hits.some((hit) => hit.term.en === term.en)) continue;
    const count = term.kind === "place" ? countBefore(text, start) : undefined;
    hits.push({ start, end, term, ...(count !== undefined ? { count } : {}) });
  }
  return hits.sort((a, b) => a.start - b.start);
}

export function glossItem(
  item: {
    category: UpdateCategory | null;
    text: string;
    material?: MaterialRef | undefined;
    urgent?: boolean;
  },
  language: UpdateLanguage,
): string | null {
  if (language === "en-IN" || !item.category) return null;

  if (item.category === "materials" && item.material && item.material.key !== "other") {
    const name = (materialLabel(item.material.key) ?? item.material.key).toLowerCase();
    if (item.material.qty === undefined) return `Need ${name}`;
    return `Need ${formatQuantity(item.material.qty)} ${unitLabel(item.material.unit)} of ${name}`;
  }

  const hits = findTerms(item.text);
  const things = hits.filter((hit) => hit.term.kind === "thing").map((hit) => hit.term.en);
  const states = hits.filter((hit) => hit.term.kind === "state").map((hit) => hit.term.en);
  const places = hits
    .filter((hit) => hit.term.kind === "place")
    .map((hit) => (hit.count && hit.count > 1 ? `${hit.count} ${hit.term.en}` : hit.term.en));
  if (things.length === 0 && states.length === 0 && places.length === 0) return null;

  let subject = things.join(" and ");
  if (states.length) subject = subject ? `${subject} ${states.join(", ")}` : states.join(", ");
  if (places.length) subject = subject ? `${subject} — ${places.join(", ")}` : places.join(", ");
  const urgent = item.category === "issues" && item.urgent ? " (danger)" : "";
  return `${LEAD[item.category]}: ${subject}${urgent}`;
}
