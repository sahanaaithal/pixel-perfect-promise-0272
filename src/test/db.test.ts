// @vitest-environment node
import { describe, expect, it } from "vitest";

import { aggregateMaterials } from "@/lib/kaarya";
import { createRepository, openDatabase } from "@/server/db.server";

function freshRepository() {
  return createRepository(openDatabase(":memory:"));
}

const photoBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

describe("site log repository", () => {
  it("seeds the demonstration log only once", () => {
    const repository = freshRepository();
    repository.seedIfEmpty();
    const count = repository.listUpdates().length;
    repository.removeDemo("Test");
    repository.seedIfEmpty();
    expect(count).toBeGreaterThan(0);
    expect(repository.listUpdates()).toHaveLength(0);
  });

  it("stores an update, rebuilding its items on the server, and ignores a retried submit", () => {
    const repository = freshRepository();
    const input = {
      id: "u-test-1",
      createdAt: "2026-11-30T05:00:00.000Z",
      language: "kn-IN" as const,
      transcript: "ಇಟ್ಟಿಗೆ ಕೆಲಸ ಮುಗಿಸಿದ್ದೇವೆ ಇನ್ನೂ 15 ಸಿಮೆಂಟ್ ಚೀಲಗಳು ಬೇಕು",
      worker: "Manjunath",
      overrides: [],
      photos: [
        { id: "p1", name: "wall.jpg", mime: "image/jpeg", width: 4, height: 3, bytes: photoBytes },
      ],
    };
    const first = repository.addUpdate(input);
    const retry = repository.addUpdate(input);
    const versionAfter = repository.version();

    expect(first.created).toBe(true);
    expect(retry.created).toBe(false);
    expect(repository.version()).toBe(versionAfter);

    const [stored] = repository.listUpdates();
    expect(stored?.items.map((item) => item.category)).toEqual(["completed", "materials"]);
    expect(stored?.items[1]?.material).toEqual({ key: "cement", qty: 15, unit: "bags" });
    expect(stored?.photos).toEqual([{ id: "u-test-1-p1", name: "wall.jpg", width: 4, height: 3 }]);
    expect(repository.getPhoto("u-test-1-p1")?.bytes).toEqual(photoBytes);
  });

  it("records who changed a status and when", () => {
    const repository = freshRepository();
    repository.restoreDemo("Test", new Date("2026-11-30T07:35:00.000Z"));
    const cement = aggregateMaterials(repository.listUpdates()).find(
      (group) => group.key === "cement" && group.status === "open",
    );
    const ids = cement?.requests.map((request) => request.id) ?? [];
    expect(ids).toHaveLength(3);

    const before = repository.version();
    expect(repository.setStatus(ids, "ordered", "Priya")).toBe(3);
    expect(repository.version()).toBeGreaterThan(before);

    const ordered = aggregateMaterials(repository.listUpdates()).find(
      (group) => group.key === "cement" && group.status === "ordered" && group.totalQty === 45,
    );
    expect(
      ordered?.requests.every((request) => request.statusBy === "Priya" && request.statusAt),
    ).toBe(true);
  });

  it("moves an item by hand and recomputes its quantity", () => {
    const repository = freshRepository();
    repository.addUpdate({
      id: "u-move-1",
      createdAt: new Date().toISOString(),
      language: "en-IN",
      transcript: "Two loads of sand arrived wet.",
      worker: "Salim",
      overrides: [],
      photos: [],
    });
    const item = repository.listUpdates()[0]?.items[0];
    expect(item).toBeDefined();
    repository.moveItem(item?.id ?? "", "materials", "Priya");
    const moved = repository.listUpdates()[0]?.items[0];
    expect(moved).toMatchObject({
      category: "materials",
      manual: true,
      material: { key: "sand", qty: 2, unit: "loads" },
    });
  });

  it("deletes an update with its items and photos", () => {
    const repository = freshRepository();
    repository.addUpdate({
      id: "u-del-1",
      createdAt: new Date().toISOString(),
      language: "en-IN",
      transcript: "Pipe is leaking.",
      worker: "Salim",
      overrides: [],
      photos: [{ id: "p1", name: "pipe.jpg", mime: "image/jpeg", bytes: photoBytes }],
    });
    expect(repository.deleteUpdate("u-del-1", "Priya")).toBe(1);
    expect(repository.listUpdates()).toHaveLength(0);
    expect(repository.getPhoto("u-del-1-p1")).toBeUndefined();
  });
});
