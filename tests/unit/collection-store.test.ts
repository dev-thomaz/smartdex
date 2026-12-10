import { IDBFactory } from "fake-indexeddb";
import { openDB } from "idb";
import { beforeEach, describe, expect, it } from "vitest";

import {
  closeDB,
  DB_NAME,
  readAllCollections,
  writeCollection,
  type SmartDexDB,
} from "@/lib/storage/db";
import { resetCollectionStore, useCollectionStore } from "@/stores/collection-store";

const store = () => useCollectionStore.getState();

beforeEach(async () => {
  await closeDB();
  globalThis.indexedDB = new IDBFactory();
  resetCollectionStore();
});

/** Simulates closing and reopening the browser: memory is lost, IndexedDB stays. */
async function reopen() {
  await closeDB();
  resetCollectionStore();
  await store().hydrate();
}

describe("collection persistence", () => {
  it("upgrades old HOME marks without guessing which form was caught", async () => {
    const legacy = await openDB<SmartDexDB>(DB_NAME, 1, {
      upgrade(db) {
        db.createObjectStore("collections", { keyPath: "gameId" });
        db.createObjectStore("preferences");
      },
    });
    await legacy.put("collections", {
      gameId: "pokemon-home",
      caught: [89],
      updatedAt: "2026-12-09",
    });
    await legacy.put("collections", {
      gameId: "firered",
      caught: [1, 2, 3],
      updatedAt: "2026-12-09",
    });
    legacy.close();

    await store().hydrate();
    expect(store().caught["pokemon-home"]).toEqual(new Set([89]));
    expect(store().owned.firered).toEqual(new Set([1, 2, 3]));
    expect(store().caught.firered).toEqual(new Set([1, 2, 3]));
    expect(store().owned["pokemon-home"]).toEqual(new Set([89]));
    expect(store().forms["pokemon-home"]).toEqual({});
    expect(
      (await readAllCollections()).find(({ gameId }) => gameId === "pokemon-home"),
    ).toMatchObject({ gameId: "pokemon-home", caught: [89], owned: [89], forms: {} });

    await store().toggleOwned("pokemon-home", 89, 10113);
    await store().toggleOwned("pokemon-home", 89, 89);
    await reopen();
    expect(store().caught["pokemon-home"]).toEqual(new Set([89]));
    expect(store().forms["pokemon-home"]).toEqual({ 89: [10113, 89] });
    await store().toggleOwned("pokemon-home", 89, 89);
    expect(store().owned["pokemon-home"]).toEqual(new Set([89]));
    await store().toggleOwned("pokemon-home", 89, 10113);
    expect(store().owned["pokemon-home"]).toEqual(new Set());
    expect(store().caught["pokemon-home"]).toEqual(new Set([89]));
    expect(store().knownForms["pokemon-home"]).toEqual({ 89: [10113, 89] });
  });

  it("persists caught species across reloads", async () => {
    await store().toggle("sword", 810);
    await store().toggle("sword", 813);
    await reopen();
    expect([...(store().caught.sword ?? [])].sort()).toEqual([810, 813]);
    expect(store().status).toBe("ready");
  });

  it("unmarks a species", async () => {
    await store().toggle("sword", 810);
    await store().toggle("sword", 810);
    await reopen();
    expect(store().caught.sword?.has(810)).toBe(false);
  });

  it("keeps progress independent per game", async () => {
    await store().setCaught("sword", 25, true);
    await store().setCaught("shield", 133, true);
    await reopen();
    expect([...(store().caught.sword ?? [])]).toEqual([25]);
    expect([...(store().caught.shield ?? [])]).toEqual([133]);
  });

  it("never overwrites stored data when toggling before hydration finished", async () => {
    await store().setCaught("sword", 1, true);
    await closeDB();
    resetCollectionStore(); // fresh page, not hydrated yet
    await store().setCaught("sword", 2, true);
    const stored = await readAllCollections();
    expect(stored.find((c) => c.gameId === "sword")?.caught.sort()).toEqual([1, 2]);
  });
});

describe("Living Dex transfers", () => {
  it("moves ownership as a batch, preserves origin records and retains exact forms after reload", async () => {
    await store().toggleOwned("pokemon-home", 89, 89);
    await store().toggleOwned("pokemon-home", 89, 10113);
    await store().toggleOwned("pokemon-home", 1);
    await store().transferOwned("pokemon-home", "lets-go-pikachu", [
      { speciesId: 89, formId: 10113 },
      { speciesId: 1 },
    ]);
    await reopen();
    expect(store().caught["pokemon-home"]).toEqual(new Set([89, 1]));
    expect(store().owned["pokemon-home"]).toEqual(new Set([89]));
    expect(store().forms["pokemon-home"]).toEqual({ 89: [89] });
    expect(store().caught["lets-go-pikachu"]).toEqual(new Set([89, 1]));
    expect(store().owned["lets-go-pikachu"]).toEqual(new Set([89, 1]));
    expect(store().forms["lets-go-pikachu"]).toEqual({ 89: [10113] });
  });

  it("leaves both collections intact when a later item in a batch is unavailable", async () => {
    await store().toggleOwned("firered", 1);
    await store().setCaught("firered", 2, true);
    await store().setOwned("firered", { speciesId: 2 }, false);
    await expect(
      store().transferOwned("firered", "leafgreen", [{ speciesId: 1 }, { speciesId: 2 }]),
    ).rejects.toThrow("A posse");
    await reopen();
    expect(store().owned.firered).toEqual(new Set([1]));
    expect(store().caught.firered).toEqual(new Set([1, 2]));
    expect(store().owned.leafgreen).toBeUndefined();
  });

  it("identifies a duplicate from another tab and reloads ownership without applying part of the batch", async () => {
    await store().setCaught("pokemon-home", 403, true);
    await store().setCaught("pokemon-home", 405, true);
    await store().setCaught("brilliant-diamond", 387, true);
    await writeCollection({
      gameId: "brilliant-diamond",
      caught: [387, 405],
      owned: [387, 405],
      updatedAt: "2026-12-10",
    });

    await expect(
      store().transferOwned("pokemon-home", "brilliant-diamond", [
        { speciesId: 403 },
        { speciesId: 405 },
      ]),
    ).rejects.toMatchObject({ reason: "destination-duplicate", pokemon: { speciesId: 405 } });
    expect(store().owned["brilliant-diamond"]).toEqual(new Set([387, 405]));
    expect(store().owned["pokemon-home"]).toEqual(new Set([403, 405]));
    await store().transferOwned("pokemon-home", "brilliant-diamond", [{ speciesId: 403 }]);
    await reopen();
    expect(store().caught["brilliant-diamond"]).toEqual(new Set([387, 405, 403]));
    expect(store().owned["pokemon-home"]).toEqual(new Set([405]));
  });
});

describe("import", () => {
  it("merges with existing progress", async () => {
    await store().setCaught("sword", 1, true);
    await store().importCollections({ sword: { caught: [2, 3], updatedAt: "x" } }, "merge");
    await reopen();
    expect([...(store().caught.sword ?? [])].sort()).toEqual([1, 2, 3]);
  });

  it("replaces only the games in the backup", async () => {
    await store().setCaught("sword", 1, true);
    await store().setCaught("shield", 9, true);
    await store().importCollections({ sword: { caught: [5], updatedAt: "x" } }, "replace");
    await reopen();
    expect([...(store().caught.sword ?? [])]).toEqual([5]);
    expect([...(store().caught.shield ?? [])]).toEqual([9]);
  });

  it("exports a snapshot that can be imported again", async () => {
    await store().setCaught("shield", 7, true);
    const snapshot = store().snapshot();
    expect(snapshot.shield?.caught).toEqual([7]);
  });
});

describe("independent progress across versions", () => {
  it("catching in FireRed does not mark LeafGreen", async () => {
    await store().setCaught("firered", 6, true);
    await reopen();
    expect(store().caught.firered?.has(6)).toBe(true);
    expect(store().caught.leafgreen?.has(6) ?? false).toBe(false);
  });

  it("import keeps each game's progress separate", async () => {
    await store().importCollections(
      { firered: { caught: [1, 2], updatedAt: "x" }, leafgreen: { caught: [3], updatedAt: "x" } },
      "replace",
    );
    await reopen();
    expect([...(store().caught.firered ?? [])].sort()).toEqual([1, 2]);
    expect([...(store().caught.leafgreen ?? [])]).toEqual([3]);
  });
});
