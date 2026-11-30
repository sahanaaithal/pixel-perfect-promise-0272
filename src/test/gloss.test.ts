import { describe, expect, it } from "vitest";

import { glossItem } from "@/lib/gloss";
import { createUpdate } from "@/lib/kaarya";

const gloss = (transcript: string, language: "kn-IN" | "hi-IN") =>
  createUpdate({ transcript, language, worker: "Test" }).items.map((item) =>
    glossItem(item, language),
  );

describe("English line for Kannada and Hindi items", () => {
  it("glosses the Kannada demo", () => {
    expect(
      gloss(
        "ಇಂದು ಎರಡು ಕೊಠಡಿಗಳ ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ. ಇನ್ನೂ 15 ಸಿಮೆಂಟ್ ಚೀಲಗಳು ಬೇಕು. ವಿದ್ಯುತ್ ಕೆಲಸ ಬಾಕಿ ಇದೆ.",
        "kn-IN",
      ),
    ).toEqual([
      "Done: brickwork — 2 rooms",
      "Need 15 bags of cement",
      "Still to do: electrical work",
    ]);
  });

  it("glosses the Hindi demo and an urgent problem", () => {
    expect(
      gloss(
        "आज दो कमरों की ईंट का काम पूरा किया। 15 सीमेंट की बोरियां और चाहिए। बिजली का काम अभी बाकी है।",
        "hi-IN",
      ),
    ).toEqual([
      "Done: brickwork — 2 rooms",
      "Need 15 bags of cement",
      "Still to do: electrical work",
    ]);
    expect(gloss("तीसरी मंज़िल की मचान ढीली है, खतरा है।", "hi-IN")).toEqual([
      "Problem: scaffolding loose — third floor (danger)",
    ]);
    expect(gloss("पानी की टंकी लीक हो रही है।", "hi-IN")).toEqual(["Problem: water tank leaking"]);
  });

  it("returns null when nothing is recognised, so the original is shown", () => {
    expect(gloss("ಇವತ್ತು ಬಿಸಿಲು ಜಾಸ್ತಿ", "kn-IN")).toEqual([null]);
    expect(glossItem({ category: "completed", text: "कुछ नया हुआ" }, "hi-IN")).toBeNull();
  });
});
