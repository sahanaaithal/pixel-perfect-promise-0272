import type { UpdateCategory, UpdateLanguage } from "./types";

/**
 * Keyword lexicon for sorting site updates. Every list is checked regardless of the
 * selected language, because site speech mixes languages freely ("cement ಬೇಕು").
 *
 * Kannada and Hindi entries are stems matched as substrings (\b does not work for
 * Indic scripts). A lookbehind on the script range stands in for a word start where a
 * stem is also a common verb suffix.
 */

export interface Signal {
  re: RegExp;
  weight: number;
}

const KN = "\\u0C80-\\u0CFF";
/** Kannada word start: not preceded by another Kannada letter or sign. */
const knWord = (stem: string) => new RegExp(`(?<![${KN}])(?:${stem})`, "u");

export const CATEGORY_SIGNALS: Record<UpdateCategory, Signal[]> = {
  completed: [
    {
      re: /\b(?:completed?|finish(?:ed)?|done|installed|laid|built|painted|fixed|repaired|poured|plastered|casted|erected|wrapped up)\b/i,
      weight: 3,
    },
    { re: /पूरा|पूरी|पूर्ण|खत्म|ख़त्म|समाप्त/u, weight: 3 },
    {
      re: /हो गया|हो गई|हो गए|कर दिया|कर दी|लगा दिया|लगा दी|बना दिया|डाल दिया|लगाया|बनाया/u,
      weight: 2,
    },
    { re: /किया|की गई/u, weight: 1 },
    { re: /ಮುಗಿ|ಪೂರ್ಣ/u, weight: 3 },
    {
      re: /ಮಾಡಿದ್ದೇವೆ|ಮಾಡಿದೆವು|ಮಾಡಿದೆ|ಕಟ್ಟಿದ್ದೇವೆ|ಕಟ್ಟಿದೆ|ಹಾಕಿದ್ದೇವೆ|ಹಾಕಿದೆ|ಆಯಿತು|ಆಗಿದೆ/u,
      weight: 2,
    },
  ],
  materials: [
    {
      re: /\b(?:need|needs|needed|require[ds]?|required|requirement|want|wanted|short(?:age)? of|order|bring|send|supply)\b/i,
      weight: 3,
    },
    { re: /\b(?:ran|run|running) out\b|\bout of\b/i, weight: 4 },
    { re: /चाहिए|जरूरत|ज़रूरत|आवश्यकता|आवश्यक|मंगा|मँगा|मंगवा|भेज|लाना है|ले आओ/u, weight: 3 },
    { re: knWord("ಬೇಕು|ಬೇಕಾಗಿದೆ|ಬೇಕಾಗಿವೆ|ಅಗತ್ಯ|ಕಳುಹಿಸಿ|ಕಳಿಸಿ|ತರಿಸಿ|ತನ್ನಿ"), weight: 3 },
    { re: /ಖಾಲಿ/u, weight: 4 },
  ],
  pending: [
    {
      re: /\b(?:pending|remaining|remains?|incomplete|unfinished|yet to|left to|to be done|tomorrow|have to|has to|will (?:do|finish|start|complete))\b/i,
      weight: 3,
    },
    { re: /\bstill\b/i, weight: 1 },
    {
      re: /बाकी|बाक़ी|अधूरा|अधूरी|अभी तक नहीं|शुरू नहीं|करना है|करनी है|करने हैं|होना है|कल कर|कल होगा/u,
      weight: 3,
    },
    {
      re: /ಬಾಕಿ|ಉಳಿದಿದೆ|ಉಳಿದಿವೆ|ಮಾಡಬೇಕು|ಮಾಡಬೇಕಾಗಿದೆ|ಆಗಬೇಕು|ನಾಳೆ|ಶುರುವಾಗಿಲ್ಲ|ಶುರು ಆಗಿಲ್ಲ|ಪ್ರಾರಂಭವಾಗಿಲ್ಲ/u,
      weight: 3,
    },
    { re: /ಇನ್ನೂ|अभी/u, weight: 1 },
  ],
  issues: [
    {
      re: /\b(?:problems?|issues?|blocked|blockage|delay(?:ed)?|leak(?:s|ing|age)?|broken|broke|cracks?|cracked|damaged?|unsafe|danger(?:ous)?|injur(?:y|ed|ies)|accident|hurt|fell|fallen|collapsed?|short circuit|stuck|stopped|not working|missing|stolen|theft|flood(?:ed|ing)?|seepage|loose|fire)\b/i,
      weight: 3,
    },
    {
      // "आग" (fire) but not "आगे" (ahead).
      re: /समस्या|दिक्कत|परेशानी|रिसाव|टपक|टूट|दरार|खराब|ख़राब|खतरा|ख़तरा|चोट|गिर|रुक|चोरी|लीक|ढीला|ढीली|ढीले|आग(?!े)|करंट/u,
      weight: 3,
    },
    {
      re: /ಸಮಸ್ಯೆ|ತೊಂದರೆ|ಅಡಚಣೆ|ಸೋರಿಕೆ|ಸೋರು|ಬಿರುಕು|ಒಡೆದ|ಮುರಿದ|ಹಾಳಾ|ಅಪಾಯ|ಗಾಯ|ಬಿದ್ದ|ನಿಂತಿದೆ|ಕಳ್ಳತನ|ಕಳುವು|ಸಡಿಲ|ಬೆಂಕಿ/u,
      weight: 3,
    },
    // "ತಡ" (late) but not "ತಡೆ" (barrier, as in ತಡೆಗೋಡೆ retaining wall).
    { re: knWord("ತಡ(?!ೆ)"), weight: 3 },
  ],
};

/** "Not finished" and friends: the sentence is about pending work, not completed work. */
export const NEGATED_COMPLETION: RegExp[] = [
  /\b(?:not|never|yet to)\b(?:\s+\S+){0,2}?\s+(?:complete[d]?|finish(?:ed)?|done|fixed|installed|started|built|ready)\b/i,
  /\b(?:is|are|was|were|has|have|had|did|could|wo)n['’]t\b/i,
  /(?:पूरा|पूरी|खत्म|ख़त्म|शुरू)\s*नहीं|नहीं\s*(?:हुआ|हुई|हुए|किया|की|हो पाया|हो पाई|हो सका|हो सकी)/u,
  /ಆಗಿಲ್ಲ|ಮುಗಿದಿಲ್ಲ|ಮುಗಿಸಿಲ್ಲ|ಮಾಡಿಲ್ಲ|ಆಗಲಿಲ್ಲ|ಮುಗಿಯಲಿಲ್ಲ|ಕಟ್ಟಿಲ್ಲ/u,
];

/** "Cement has run out": a material noun plus a completion verb means a request. */
export const RAN_OUT: RegExp[] = [
  /\b(?:finished|over|exhausted|used up)\b/i,
  /खत्म|ख़त्म|समाप्त/u,
  /ಖಾಲಿ|ಮುಗಿದಿದೆ|ಮುಗಿಯಿತು/u,
];

/** Words that make "this is about work" explicit, so "brickwork finished" stays completed. */
export const WORK_NOUNS: RegExp[] = [
  /\b(?:work|brickwork|plaster(?:ing)?|painting|wiring|plumbing|tiling|shuttering|slab|wall|floor|roof|room|column|beam)\b/i,
  /काम|प्लास्टर|दीवार|फर्श|छत|कमरा|कमरों|स्लैब/u,
  /ಕೆಲಸ|ಗೋಡೆ|ಪ್ಲಾಸ್ಟರ್|ನೆಲ|ಛಾವಣಿ|ಕೊಠಡಿ|ಸ್ಲ್ಯಾಬ್/u,
];

export const URGENT_SIGNALS: RegExp[] = [
  /\b(?:unsafe|danger(?:ous)?|injur(?:y|ed|ies)|accident|fire|collapse[ds]?|electric shock|shock|emergency|urgent(?:ly)?|immediately|loose scaffold\w*)\b/i,
  /खतरा|ख़तरा|खतरनाक|चोट|आग(?!े)|दुर्घटना|तुरंत|फौरन|करंट/u,
  /ಅಪಾಯ|ಗಾಯ|ಬೆಂಕಿ|ಅಪಘಾತ|ತಕ್ಷಣ|ತುರ್ತು|ಕರೆಂಟ್ ಹೊಡೆ/u,
];

/** Clause connectors that start a new item mid-sentence. */
export const CLAUSE_SPLIT =
  /\s*(?:(?<!\d),(?!\d)|;|\s(?:but|however|also|then|and then|after that|plus)\s|\sand\s(?=(?:we|they|there|the|it|i|he|she|also)\b)|\s(?:लेकिन|मगर|किंतु|फिर|इसके बाद|उसके बाद|साथ ही)\s|\s(?:ಆದರೆ|ನಂತರ|ಆಮೇಲೆ|ಹಾಗೂ|ಜೊತೆಗೆ)\s)\s*/iu;

/**
 * Verb forms that end a clause in Kannada and Hindi. Speech recognition for these
 * languages rarely adds punctuation, so a boundary after one of these splits a run-on
 * transcript into the sentences the worker actually said.
 */
export const CLAUSE_FINAL_TOKEN =
  /^(?:है|हैं|चाहिए|था|थी|थे|गया|गई|गए|हुआ|हुई|हुए|दिया|लिया|ಇದೆ|ಇವೆ|ಬೇಕು|ಇಲ್ಲ|ಆಗಿದೆ|ಆಗಿಲ್ಲ|ಆಯಿತು|ಬೇಕಾಗಿದೆ)$|(?:ದ್ದೇವೆ|ದ್ದಾರೆ|ದಿದೆ|ಗಿದೆ|ಗಿಲ್ಲ|ದಿಲ್ಲ|ಸಿಲ್ಲ)$/u;

/** Tokens after which a clause-final verb does not end the clause ("है कि …"). */
export const CLAUSE_CONTINUES = /^(?:कि|की)$/u;

export interface MaterialEntry {
  key: string;
  re: RegExp;
  unit: string;
  label: Record<UpdateLanguage, string>;
}

export const MATERIALS: MaterialEntry[] = [
  {
    key: "cement",
    re: /\bcement\b|सीमेंट|सिमेंट|ಸಿಮೆಂಟ್/iu,
    unit: "bags",
    label: { "en-IN": "Cement", "hi-IN": "सीमेंट", "kn-IN": "ಸಿಮೆಂಟ್" },
  },
  {
    key: "sand",
    re: /\b(?:m-?)?sand\b|रेत|बालू|ಮರಳು|ರೇತಿ/iu,
    unit: "loads",
    label: { "en-IN": "Sand", "hi-IN": "रेत", "kn-IN": "ಮರಳು" },
  },
  {
    key: "bricks",
    re: /\bbricks?\b|\bblocks?\b|ईंट|ईंटें|ಇಟ್ಟಿಗೆ/iu,
    unit: "nos",
    label: { "en-IN": "Bricks", "hi-IN": "ईंट", "kn-IN": "ಇಟ್ಟಿಗೆ" },
  },
  {
    key: "steel",
    re: /\bsteel\b|\brods?\b|\btmt\b|\bbars?\b|सरिया|सरिये|लोहा|स्टील|ಕಬ್ಬಿಣ|ಸ್ಟೀಲ್|ರಾಡ್/iu,
    unit: "kg",
    label: { "en-IN": "Steel", "hi-IN": "सरिया", "kn-IN": "ಕಬ್ಬಿಣ" },
  },
  {
    key: "aggregate",
    re: /\baggregate\b|\bjelly\b|\bgravel\b|गिट्टी|रोड़ी|ಜಲ್ಲಿ/iu,
    unit: "loads",
    label: { "en-IN": "Aggregate", "hi-IN": "गिट्टी", "kn-IN": "ಜಲ್ಲಿ" },
  },
  {
    key: "pipes",
    re: /\bpipes?\b|पाइप|ಪೈಪ್/iu,
    unit: "pcs",
    label: { "en-IN": "Pipes", "hi-IN": "पाइप", "kn-IN": "ಪೈಪ್" },
  },
  {
    key: "wire",
    re: /\bwires?\b|\bcables?\b|तार|वायर|ವೈರ್|ತಂತಿ/iu,
    unit: "coils",
    label: { "en-IN": "Wire", "hi-IN": "तार", "kn-IN": "ವೈರ್" },
  },
  {
    key: "tiles",
    re: /\btiles?\b|टाइल|ಟೈಲ್/iu,
    unit: "boxes",
    label: { "en-IN": "Tiles", "hi-IN": "टाइल", "kn-IN": "ಟೈಲ್ಸ್" },
  },
  {
    key: "paint",
    re: /\bpaint\b|पेंट|ಪೇಂಟ್|ಬಣ್ಣ/iu,
    unit: "litres",
    label: { "en-IN": "Paint", "hi-IN": "पेंट", "kn-IN": "ಬಣ್ಣ" },
  },
  {
    key: "plywood",
    re: /\bplywood\b|\bshuttering\b|\bply\b|प्लाई|ಪ್ಲೈವುಡ್/iu,
    unit: "sheets",
    label: { "en-IN": "Plywood", "hi-IN": "प्लाई", "kn-IN": "ಪ್ಲೈವುಡ್" },
  },
];

export interface UnitEntry {
  key: string;
  re: RegExp;
  label: Record<UpdateLanguage, string>;
}

export const UNITS: UnitEntry[] = [
  {
    key: "bags",
    re: /\bbags?\b|\bsacks?\b|बोरी|बोरियां|बोरियाँ|बोरे|बैग|ಚೀಲ|ಬ್ಯಾಗ್/iu,
    label: { "en-IN": "bags", "hi-IN": "बोरी", "kn-IN": "ಚೀಲ" },
  },
  {
    key: "loads",
    re: /\bloads?\b|\btrucks?\b|\btractors?\b|\blorr(?:y|ies)\b|ट्रक|ट्रॉली|ट्राली|लोड|ಲೋಡ್|ಟ್ರಾಕ್ಟರ್|ಲಾರಿ/iu,
    label: { "en-IN": "loads", "hi-IN": "लोड", "kn-IN": "ಲೋಡ್" },
  },
  {
    key: "brass",
    re: /\bbrass\b|ब्रास|ಬ್ರಾಸ್/iu,
    label: { "en-IN": "brass", "hi-IN": "ब्रास", "kn-IN": "ಬ್ರಾಸ್" },
  },
  {
    key: "tons",
    re: /\btons?\b|\btonnes?\b|टन|ಟನ್/iu,
    label: { "en-IN": "tons", "hi-IN": "टन", "kn-IN": "ಟನ್" },
  },
  {
    key: "kg",
    re: /\bkgs?\b|\bkilos?\b|\bkilograms?\b|किलो|ಕೆಜಿ|ಕಿಲೋ/iu,
    label: { "en-IN": "kg", "hi-IN": "किलो", "kn-IN": "ಕೆಜಿ" },
  },
  {
    key: "feet",
    re: /\bfeet\b|\bft\b|\bfoot\b|फीट|फुट|ಅಡಿ/iu,
    label: { "en-IN": "ft", "hi-IN": "फीट", "kn-IN": "ಅಡಿ" },
  },
  {
    key: "litres",
    re: /\blit(?:re|er)s?\b|लीटर|ಲೀಟರ್/iu,
    label: { "en-IN": "litres", "hi-IN": "लीटर", "kn-IN": "ಲೀಟರ್" },
  },
  {
    key: "boxes",
    re: /\bbox(?:es)?\b|डिब्बे|बॉक्स|ಬಾಕ್ಸ್/iu,
    label: { "en-IN": "boxes", "hi-IN": "डिब्बे", "kn-IN": "ಬಾಕ್ಸ್" },
  },
  {
    key: "coils",
    re: /\bcoils?\b|\bbundles?\b|बंडल|ಬಂಡಲ್/iu,
    label: { "en-IN": "coils", "hi-IN": "बंडल", "kn-IN": "ಬಂಡಲ್" },
  },
  {
    key: "sheets",
    re: /\bsheets?\b|शीट|ಶೀಟ್/iu,
    label: { "en-IN": "sheets", "hi-IN": "शीट", "kn-IN": "ಶೀಟ್" },
  },
  {
    key: "pcs",
    re: /\bpieces?\b|\bpcs\b|\blengths?\b|पीस|नग|ಪೀಸ್/iu,
    label: { "en-IN": "pcs", "hi-IN": "पीस", "kn-IN": "ಪೀಸ್" },
  },
  {
    key: "nos",
    re: /\bnos\b|\bnumbers\b/iu,
    label: { "en-IN": "nos", "hi-IN": "नग", "kn-IN": "ಸಂಖ್ಯೆ" },
  },
];

/** Number words up to 20 plus round tens and hundreds, all three languages. */
export const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  hundred: 100,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पांच: 5,
  पाँच: 5,
  छह: 6,
  छः: 6,
  सात: 7,
  आठ: 8,
  नौ: 9,
  दस: 10,
  ग्यारह: 11,
  बारह: 12,
  तेरह: 13,
  चौदह: 14,
  पंद्रह: 15,
  पन्द्रह: 15,
  सोलह: 16,
  सत्रह: 17,
  अठारह: 18,
  उन्नीस: 19,
  बीस: 20,
  पच्चीस: 25,
  तीस: 30,
  चालीस: 40,
  पचास: 50,
  सौ: 100,
  ಒಂದು: 1,
  ಎರಡು: 2,
  ಮೂರು: 3,
  ನಾಲ್ಕು: 4,
  ಐದು: 5,
  ಆರು: 6,
  ಏಳು: 7,
  ಎಂಟು: 8,
  ಒಂಬತ್ತು: 9,
  ಹತ್ತು: 10,
  ಹನ್ನೊಂದು: 11,
  ಹನ್ನೆರಡು: 12,
  ಹದಿಮೂರು: 13,
  ಹದಿನಾಲ್ಕು: 14,
  ಹದಿನೈದು: 15,
  ಹದಿನಾರು: 16,
  ಹದಿನೇಳು: 17,
  ಹದಿನೆಂಟು: 18,
  ಹತ್ತೊಂಬತ್ತು: 19,
  ಇಪ್ಪತ್ತು: 20,
  ಇಪ್ಪತ್ತೈದು: 25,
  ಮೂವತ್ತು: 30,
  ನಲವತ್ತು: 40,
  ಐವತ್ತು: 50,
  ನೂರು: 100,
};

export const NUMBER_MULTIPLIERS: Record<string, number> = {
  hundred: 100,
  thousand: 1000,
  सौ: 100,
  हजार: 1000,
  हज़ार: 1000,
  ನೂರು: 100,
  ಸಾವಿರ: 1000,
};
