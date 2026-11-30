import { describe, expect, it } from "vitest";

import {
  MAX_UPDATE_PHOTOS,
  categorizeTranscript,
  createDemoUpdates,
  getCategoryCount,
  getPhotoCapacity,
} from "@/lib/kaarya";

describe("Kaarya voice update categorization", () => {
  it("organizes the construction-site demo into completed, materials, and pending work", () => {
    const updates = createDemoUpdates(new Date("2026-11-29T12:00:00.000Z"));
    const demo = updates[0];

    expect(demo?.categories).toEqual({
      completed: ["Brickwork completed in two rooms."],
      materials: ["15 cement bags"],
      pending: ["Electrical work"],
      issues: [],
    });
    expect(getCategoryCount(updates, "completed")).toBe(3);
    expect(getCategoryCount(updates, "materials")).toBe(3);
    expect(getCategoryCount(updates, "pending")).toBe(3);
    expect(getCategoryCount(updates, "issues")).toBe(1);
  });

  it("preserves Kannada and Hindi transcript sentences while sorting their categories", () => {
    const kannada = categorizeTranscript(
      "ಇಂದು ಎರಡು ಕೊಠಡಿಗಳ ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ. ಇನ್ನೂ 15 ಸಿಮೆಂಟ್ ಚೀಲಗಳು ಬೇಕು. ವಿದ್ಯುತ್ ಕೆಲಸ ಬಾಕಿ ಇದೆ.",
      "kn-IN",
    );
    const hindi = categorizeTranscript(
      "आज दो कमरों की ईंट का काम पूरा किया। 15 सीमेंट की बोरियां और चाहिए। बिजली का काम अभी बाकी है।",
      "hi-IN",
    );

    expect(kannada.completed).toEqual(["ಇಂದು ಎರಡು ಕೊಠಡಿಗಳ ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ."]);
    expect(kannada.materials).toEqual(["ಇನ್ನೂ 15 ಸಿಮೆಂಟ್ ಚೀಲಗಳು ಬೇಕು."]);
    expect(kannada.pending).toEqual(["ವಿದ್ಯುತ್ ಕೆಲಸ ಬಾಕಿ ಇದೆ."]);
    expect(hindi.completed).toEqual(["आज दो कमरों की ईंट का काम पूरा किया।"]);
    expect(hindi.materials).toEqual(["15 सीमेंट की बोरियां और चाहिए।"]);
    expect(hindi.pending).toEqual(["बिजली का काम अभी बाकी है।"]);
  });

  it("allows no more than five photos on one worker update", () => {
    expect(MAX_UPDATE_PHOTOS).toBe(5);
    expect(getPhotoCapacity(3, 4)).toEqual({ allowedCount: 2, rejectedCount: 2 });
    expect(getPhotoCapacity(5, 1)).toEqual({ allowedCount: 0, rejectedCount: 1 });
  });
});