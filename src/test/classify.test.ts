import { describe, expect, it } from "vitest";

import {
  analyzeTranscript,
  categorizeTranscript,
  extractMaterial,
  normalizeTranscript,
} from "@/lib/classify";

const categoriesOf = (text: string, lang: "kn-IN" | "hi-IN" | "en-IN") =>
  analyzeTranscript(text, lang).map((segment) => [segment.category, segment.text]);

describe("normalizeTranscript", () => {
  it("turns Devanagari and Kannada digits into ASCII digits", () => {
    expect(normalizeTranscript("१५ बोरी और ೨೦ ಚೀಲ")).toBe("15 बोरी और 20 ಚೀಲ");
  });
});

describe("sorting completed work that mentions a material", () => {
  it("keeps Kannada and Hindi brickwork in completed, not materials", () => {
    expect(
      categorizeTranscript("ಇಂದು ಎರಡು ಕೊಠಡಿಗಳ ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ.", "kn-IN").completed,
    ).toEqual(["ಇಂದು ಎರಡು ಕೊಠಡಿಗಳ ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ."]);
    expect(categorizeTranscript("आज दो कमरों की ईंट का काम पूरा किया।", "hi-IN").completed).toEqual(
      ["आज दो कमरों की ईंट का काम पूरा किया।"],
    );
  });
});

describe("speech without punctuation", () => {
  it("splits a run-on Kannada transcript at clause-final verbs", () => {
    expect(
      categoriesOf(
        "ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ ಇನ್ನೂ 15 ಸಿಮೆಂಟ್ ಚೀಲಗಳು ಬೇಕು ವಿದ್ಯುತ್ ಕೆಲಸ ಬಾಕಿ ಇದೆ",
        "kn-IN",
      ),
    ).toEqual([
      ["completed", "ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ"],
      ["materials", "ಇನ್ನೂ 15 ಸಿಮೆಂಟ್ ಚೀಲಗಳು ಬೇಕು"],
      ["pending", "ವಿದ್ಯುತ್ ಕೆಲಸ ಬಾಕಿ ಇದೆ"],
    ]);
  });

  it("splits a run-on Hindi transcript", () => {
    expect(categoriesOf("बिजली का काम अभी बाकी है 15 सीमेंट की बोरियां चाहिए", "hi-IN")).toEqual([
      ["pending", "बिजली का काम अभी बाकी है"],
      ["materials", "15 सीमेंट की बोरियां चाहिए"],
    ]);
  });

  it("splits English clauses joined by 'but'", () => {
    expect(categoriesOf("Plastering is done but we need two loads of sand", "en-IN")).toEqual([
      ["completed", "Plastering is done"],
      ["materials", "but we need two loads of sand"],
    ]);
  });

  it("keeps a two-word tail with the clause it belongs to", () => {
    const [segment, ...rest] = analyzeTranscript("तीसरी मंज़िल की मचान ढीली है, खतरा है।", "hi-IN");
    expect(rest).toEqual([]);
    expect(segment?.category).toBe("issues");
    expect(segment?.urgent).toBe(true);
    expect(segment?.text).toBe("तीसरी मंज़िल की मचान ढीली है, खतरा है।");
  });

  it("does not split a list of materials on 'and'", () => {
    expect(categoriesOf("We need sand and cement bags.", "en-IN")).toEqual([
      ["materials", "We need sand and cement bags."],
    ]);
  });
});

describe("negation", () => {
  it.each([
    ["The slab is not completed yet.", "en-IN"],
    ["Plumbing hasn't been finished.", "en-IN"],
    ["छत का काम पूरा नहीं हुआ।", "hi-IN"],
    ["ಪ್ಲಾಸ್ಟರ್ ಕೆಲಸ ಮುಗಿದಿಲ್ಲ.", "kn-IN"],
  ] as const)("files %s as pending", (text, lang) => {
    expect(analyzeTranscript(text, lang)[0]?.category).toBe("pending");
  });

  it("treats a Kannada obligation (ಮಾಡಬೇಕು) as pending, not a material request", () => {
    expect(analyzeTranscript("ಗೋಡೆ ಪ್ಲಾಸ್ಟರ್ ಇನ್ನೂ ಮಾಡಬೇಕು", "kn-IN")[0]?.category).toBe("pending");
  });
});

describe("running out", () => {
  it("reads 'cement is finished' as a material request", () => {
    expect(analyzeTranscript("Cement is finished.", "en-IN")[0]?.category).toBe("materials");
    expect(analyzeTranscript("सीमेंट खत्म हो गया।", "hi-IN")[0]?.category).toBe("materials");
    expect(analyzeTranscript("ಸಿಮೆಂಟ್ ಖಾಲಿ ಆಗಿದೆ.", "kn-IN")[0]?.category).toBe("materials");
  });
});

describe("issues", () => {
  it("does not mistake आगे (ahead) for आग (fire)", () => {
    const [segment] = analyzeTranscript("आगे का काम कल करेंगे।", "hi-IN");
    expect(segment?.category).toBe("pending");
    expect(segment?.urgent).toBe(false);
  });

  it("marks danger as urgent in each language", () => {
    expect(analyzeTranscript("The scaffolding is unsafe.", "en-IN")[0]?.urgent).toBe(true);
    expect(analyzeTranscript("ಮೇಲಿನ ಮಹಡಿಯಲ್ಲಿ ಅಪಾಯ ಇದೆ.", "kn-IN")[0]?.urgent).toBe(true);
  });

  it("leaves a sentence with no signal unsorted", () => {
    expect(analyzeTranscript("The weather was pleasant.", "en-IN")[0]?.category).toBeNull();
  });
});

describe("extractMaterial", () => {
  it.each([
    ["We need 15 more cement bags.", { key: "cement", qty: 15, unit: "bags" }],
    ["15 सीमेंट की बोरियां और चाहिए।", { key: "cement", qty: 15, unit: "bags" }],
    ["ಇನ್ನೂ 15 ಸಿಮೆಂಟ್ ಚೀಲಗಳು ಬೇಕು.", { key: "cement", qty: 15, unit: "bags" }],
    ["We need two loads of sand.", { key: "sand", qty: 2, unit: "loads" }],
    ["We need 2,000 bricks.", { key: "bricks", qty: 2000, unit: "nos" }],
    ["दो हज़ार ईंट चाहिए।", { key: "bricks", qty: 2000, unit: "nos" }],
    ["ಹತ್ತು ಚೀಲ ಸಿಮೆಂಟ್ ಬೇಕು", { key: "cement", qty: 10, unit: "bags" }],
    ["२० बोरी सीमेंट चाहिए।", { key: "cement", qty: 20, unit: "bags" }],
  ])("reads %s", (text, expected) => {
    expect(extractMaterial(normalizeTranscript(text))).toEqual(expected);
  });

  it("does not read 'दो' meaning 'give' as a quantity", () => {
    expect(extractMaterial("सीमेंट भेज दो")).toEqual({ key: "cement", unit: "bags" });
  });
});
