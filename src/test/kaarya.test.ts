import { describe, expect, it } from "vitest";

import {
  MAX_UPDATE_PHOTOS,
  activityByDay,
  aggregateMaterials,
  buildReportText,
  categoriesOf,
  categorizeTranscript,
  createDemoUpdates,
  createUpdate,
  getCategoryCount,
  getDailyReport,
  getPhotoCapacity,
  localDateKey,
  nextStatus,
  openIssues,
  parseLegacyUpdates,
  pendingTasks,
  shiftDateKey,
} from "@/lib/kaarya";

const NOW = new Date("2026-11-30T13:05:00+05:30");
const IST = "Asia/Kolkata";

describe("demo data", () => {
  const updates = createDemoUpdates(NOW);
  const today = updates.filter((update) => localDateKey(update.createdAt, IST) === "2026-11-30");

  it("sorts the English demo into short contractor-ready phrases", () => {
    const ravi = updates.find((update) => update.id === "demo-2");
    expect(ravi && categoriesOf(ravi)).toEqual({
      completed: ["Brickwork completed in two rooms."],
      materials: ["15 cement bags"],
      pending: ["Electrical work"],
      issues: [],
    });
  });

  it("counts today's work: four completed (Salim's plaster included), three each of materials and pending, two issues", () => {
    expect(getCategoryCount(today, "completed")).toBe(4);
    expect(getCategoryCount(today, "materials")).toBe(3);
    expect(getCategoryCount(today, "pending")).toBe(3);
    expect(getCategoryCount(today, "issues")).toBe(2);
  });

  it("preserves Kannada and Hindi sentences verbatim", () => {
    const kannada = categorizeTranscript(
      "ಇಂದು ಎರಡು ಕೊಠಡಿಗಳ ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ. ಇನ್ನೂ 15 ಸಿಮೆಂಟ್ ಚೀಲಗಳು ಬೇಕು. ವಿದ್ಯುತ್ ಕೆಲಸ ಬಾಕಿ ಇದೆ.",
      "kn-IN",
    );
    const hindi = categorizeTranscript(
      "आज दो कमरों की ईंट का काम पूरा किया। 15 सीमेंट की बोरियां और चाहिए। बिजली का काम अभी बाकी है।",
      "hi-IN",
    );
    expect(kannada).toEqual({
      completed: ["ಇಂದು ಎರಡು ಕೊಠಡಿಗಳ ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ."],
      materials: ["ಇನ್ನೂ 15 ಸಿಮೆಂಟ್ ಚೀಲಗಳು ಬೇಕು."],
      pending: ["ವಿದ್ಯುತ್ ಕೆಲಸ ಬಾಕಿ ಇದೆ."],
      issues: [],
    });
    expect(hindi).toEqual({
      completed: ["आज दो कमरों की ईंट का काम पूरा किया।"],
      materials: ["15 सीमेंट की बोरियां और चाहिए।"],
      pending: ["बिजली का काम अभी बाकी है।"],
      issues: [],
    });
  });

  it("adds up the cement asked for in three languages", () => {
    const cement = aggregateMaterials(today).find(
      (group) => group.key === "cement" && group.status === "open",
    );
    expect(cement?.totalQty).toBe(45);
    expect(cement?.unit).toBe("bags");
    expect(cement?.requests.map((request) => request.worker).sort()).toEqual([
      "Manjunath",
      "Ravi Kumar",
      "Suresh Yadav",
    ]);
  });

  it("lists the urgent issue first", () => {
    expect(openIssues(updates).map((issue) => [issue.worker, issue.urgent])).toEqual([
      ["Imran", true],
      ["Salim Khan", false],
    ]);
  });

  it("drops pending tasks that were marked done", () => {
    expect(
      pendingTasks(updates).some(
        (task) => task.worker === "Manjunath" && task.text.includes("ಪ್ಲಂಬಿಂಗ್"),
      ),
    ).toBe(false);
  });
});

describe("manual corrections", () => {
  it("moves an item and recomputes what the new category needs", () => {
    const update = createUpdate({
      transcript: "We should get the sand tested. The weather was pleasant.",
      language: "en-IN",
      worker: "Ravi",
      overrides: [
        { text: "We should get the sand tested.", category: "pending" },
        { text: "The weather was pleasant.", category: "discard" },
      ],
    });
    expect(update.items).toHaveLength(1);
    expect(update.items[0]).toMatchObject({ category: "pending", manual: true });
    expect(update.items[0]?.material).toBeUndefined();
  });
});

describe("statuses", () => {
  it("walks each category's flow", () => {
    expect(nextStatus("materials", "open")).toBe("ordered");
    expect(nextStatus("materials", "ordered")).toBe("delivered");
    expect(nextStatus("materials", "delivered")).toBeUndefined();
    expect(nextStatus("issues", "open")).toBe("resolved");
    expect(nextStatus("completed", "open")).toBeUndefined();
  });
});

describe("dates use the site's local day, not UTC", () => {
  // 02:30 IST on 30 Nov is still 29 Nov in UTC.
  const lateNight = createUpdate({
    transcript: "Water tank is leaking.",
    language: "en-IN",
    worker: "Night guard",
    createdAt: "2026-11-29T21:00:00.000Z",
  });

  it("files a 02:30 IST update under 30 November", () => {
    expect(localDateKey(lateNight.createdAt, IST)).toBe("2026-11-30");
    expect(
      getDailyReport([lateNight], "2026-11-30", IST).find((s) => s.category === "issues")?.items,
    ).toHaveLength(1);
    expect(getDailyReport([lateNight], "2026-11-29", IST).every((s) => s.items.length === 0)).toBe(
      true,
    );
  });

  it("builds a 14-day activity strip ending today", () => {
    const strip = activityByDay(createDemoUpdates(NOW), "2026-11-30", 14, IST);
    expect(strip).toHaveLength(14);
    expect(strip[0]?.dateKey).toBe("2026-11-17");
    expect(strip.at(-1)).toMatchObject({ dateKey: "2026-11-30", count: 5 });
  });

  it("shifts date keys across month ends", () => {
    expect(shiftDateKey("2026-12-01", -1)).toBe("2026-11-30");
  });
});

describe("report text", () => {
  it("summarises the day for WhatsApp", () => {
    const text = buildReportText(createDemoUpdates(NOW), "2026-11-30", "Jayanagar G+2", IST);
    expect(text).toContain("*Jayanagar G+2* — site report");
    expect(text).toContain("5 updates received");
    expect(text).toContain("URGENT:");
    expect(text).toContain("Cement, 15 bags");
  });
});

describe("legacy browser storage", () => {
  it("keeps every valid record and skips broken ones and demos", () => {
    const parsed = parseLegacyUpdates([
      {
        id: "a",
        createdAt: "2026-11-01T10:00:00Z",
        language: "en-IN",
        transcript: "Tiles are done.",
        worker: "Asha",
        isDemo: false,
        photos: [],
      },
      { id: "b", createdAt: "not a date", language: "en-IN", transcript: "Broken", isDemo: false },
      {
        id: "c",
        createdAt: "2026-11-01T10:00:00Z",
        language: "en-IN",
        transcript: "Demo",
        isDemo: true,
      },
      "garbage",
    ]);
    expect(parsed.map((entry) => entry.update.id)).toEqual(["legacy-a"]);
    expect(parsed[0]?.update.items[0]?.category).toBe("completed");
  });
});

describe("photo limit", () => {
  it("allows no more than five photos on one worker update", () => {
    expect(MAX_UPDATE_PHOTOS).toBe(5);
    expect(getPhotoCapacity(3, 4)).toEqual({ allowedCount: 2, rejectedCount: 2 });
    expect(getPhotoCapacity(5, 1)).toEqual({ allowedCount: 0, rejectedCount: 1 });
  });
});
