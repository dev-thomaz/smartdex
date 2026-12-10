/**
 * IndexedDB persistence (client only).
 *
 * Schema history — bump DB_VERSION and add a branch to `upgrade` for every
 * structural change; never edit an existing branch.
 *   v1: `collections` (keyPath gameId) and `preferences` (out-of-line keys).
 *   v2: `collections` may also store registered forms by species.
 *   v3: `collections` separate Pokédex registration from current ownership.
 *   v4: start main-game inventories from existing registrations and remember known forms.
 */

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { isTrackerId } from "@/features/games/config";
import type { OwnedForms } from "@/types/domain";

export const DB_NAME = "smartdex";
export const DB_VERSION = 4;

export interface StoredCollection {
  gameId: string;
  /** National Pokédex numbers (species ids) marked as caught. */
  caught: number[];
  owned?: number[];
  forms?: OwnedForms;
  knownForms?: OwnedForms;
  updatedAt: string;
}

export interface SmartDexDB extends DBSchema {
  collections: { key: string; value: StoredCollection };
  preferences: { key: string; value: unknown };
}

let dbPromise: Promise<IDBPDatabase<SmartDexDB>> | null = null;

export function isStorageAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

export function getDB(): Promise<IDBPDatabase<SmartDexDB>> {
  if (!isStorageAvailable()) {
    return Promise.reject(new Error("IndexedDB indisponível neste navegador."));
  }
  dbPromise ??= openDB<SmartDexDB>(DB_NAME, DB_VERSION, {
    async upgrade(db, oldVersion, _newVersion, transaction) {
      if (oldVersion < 1) {
        db.createObjectStore("collections", { keyPath: "gameId" });
        db.createObjectStore("preferences");
      }
      if (oldVersion === 1) {
        for await (const cursor of transaction.objectStore("collections")) {
          await cursor.update({ ...cursor.value, forms: cursor.value.forms ?? {} });
        }
      }
      if (oldVersion > 0 && oldVersion < 3) {
        for await (const cursor of transaction.objectStore("collections")) {
          const entry = cursor.value;
          await cursor.update({ ...entry, owned: isTrackerId(entry.gameId) ? entry.caught : [] });
        }
      }
      if (oldVersion > 0 && oldVersion < 4) {
        for await (const cursor of transaction.objectStore("collections")) {
          const entry = cursor.value;
          const owned = isTrackerId(entry.gameId)
            ? (entry.owned ?? entry.caught)
            : [...new Set([...entry.caught, ...(entry.owned ?? [])])];
          await cursor.update({ ...entry, owned, knownForms: entry.forms ?? {} });
        }
      }
    },
  }).catch((error: unknown) => {
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}

/** Test helper: forget the cached connection. */
export async function closeDB(): Promise<void> {
  if (!dbPromise) return;
  const db = await dbPromise.catch(() => null);
  db?.close();
  dbPromise = null;
}

export async function readAllCollections(): Promise<StoredCollection[]> {
  const db = await getDB();
  return db.getAll("collections");
}

export async function writeCollection(collection: StoredCollection): Promise<void> {
  const db = await getDB();
  await db.put("collections", collection);
}

/** Read and update the affected collections in one IndexedDB transaction. */
export async function updateCollections<T extends StoredCollection>(
  keys: readonly string[],
  update: (collections: (StoredCollection | undefined)[]) => T[],
): Promise<T[]> {
  const db = await getDB();
  const tx = db.transaction("collections", "readwrite");
  try {
    const current = await Promise.all(keys.map((key) => tx.store.get(key)));
    const collections = update(current);
    await Promise.all([...collections.map((c) => tx.store.put(c)), tx.done]);
    return collections;
  } catch (error) {
    await tx.done.catch(() => undefined);
    throw error;
  }
}

export async function readPreference<T>(key: string): Promise<T | undefined> {
  const db = await getDB();
  return (await db.get("preferences", key)) as T | undefined;
}

export async function writePreference(key: string, value: unknown): Promise<void> {
  const db = await getDB();
  await db.put("preferences", value, key);
}
