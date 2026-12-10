/**
 * JSON backup format for SmartDex collections.
 *
 * Includes the personal collections registered in SmartDex.
 *
 * Versioning: `schemaVersion` identifies the file format. When the format
 * changes, add a new schema, bump BACKUP_SCHEMA_VERSION and extend
 * `migrateBackup` so older files keep importing.
 */

import { z } from "zod";

import { isCollectionId, isTrackerId, type CollectionId } from "@/features/games/config";
import type { OwnedForms } from "@/types/domain";
import { mergeOwnedForms } from "./forms";

export const BACKUP_APP_ID = "smartdex";
export const BACKUP_SCHEMA_VERSION = 4;

const speciesIdSchema = z.number().int().positive().max(100_000);
const formsSchema = z.record(z.string().regex(/^[1-9]\d{0,5}$/), z.array(speciesIdSchema).max(500));

const collectionSchema = z.object({
  caught: z.array(speciesIdSchema).max(10_000),
  owned: z.array(speciesIdSchema).max(10_000).optional(),
  forms: formsSchema.optional(),
  knownForms: formsSchema.optional(),
  updatedAt: z.string().optional(),
});

const backupSchema = z.object({
  app: z.literal(BACKUP_APP_ID),
  schemaVersion: z.literal(BACKUP_SCHEMA_VERSION),
  exportedAt: z.string(),
  collections: z.record(z.string(), collectionSchema),
  preferences: z
    .object({
      lastGame: z.string().optional(),
      theme: z.enum(["light", "dark", "system"]).optional(),
    })
    .optional(),
});

export type Backup = z.infer<typeof backupSchema>;

export interface BackupCollection {
  caught: number[];
  owned?: number[];
  forms?: OwnedForms;
  knownForms?: OwnedForms;
  updatedAt: string;
}

export interface ParsedBackup {
  collections: Partial<Record<CollectionId, BackupCollection>>;
  preferences: Backup["preferences"];
  exportedAt: string;
  /** Game ids present in the file but unknown to this version of the app. */
  ignoredGames: string[];
}

export type ParseResult = { ok: true; backup: ParsedBackup } | { ok: false; error: string };

export function createBackup(input: {
  collections: Partial<Record<CollectionId, BackupCollection>>;
  preferences?: Backup["preferences"];
  now?: Date;
}): Backup {
  const collections: Backup["collections"] = {};
  for (const [gameId, collection] of Object.entries(input.collections)) {
    if (!collection) continue;
    const caught = new Set(collection.caught);
    const owned = new Set(collection.owned ?? caught);
    const forms = mergeOwnedForms({}, collection.forms ?? {}, owned);
    const knownForms = mergeOwnedForms(
      collection.knownForms ?? {},
      forms,
      new Set([...caught, ...owned]),
    );
    collections[gameId] = {
      caught: [...caught].sort((a, b) => a - b),
      owned: [...owned].sort((a, b) => a - b),
      ...(Object.keys(forms).length > 0 && { forms }),
      ...(Object.keys(knownForms).length > 0 && { knownForms }),
      updatedAt: collection.updatedAt,
    };
  }
  return {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: (input.now ?? new Date()).toISOString(),
    collections,
    preferences: input.preferences,
  };
}

/** Upgrades any supported older format to the current one. */
function migrateBackup(data: unknown): unknown {
  if (
    typeof data === "object" &&
    data !== null &&
    "schemaVersion" in data &&
    (data.schemaVersion === 1 || data.schemaVersion === 2 || data.schemaVersion === 3)
  ) {
    return { ...data, schemaVersion: BACKUP_SCHEMA_VERSION };
  }
  return data;
}

export function parseBackup(text: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "O arquivo não é um JSON válido." };
  }

  if (
    typeof json !== "object" ||
    json === null ||
    (json as { app?: unknown }).app !== BACKUP_APP_ID
  ) {
    return { ok: false, error: "Este arquivo não é um backup do SmartDex." };
  }

  const version = (json as { schemaVersion?: unknown }).schemaVersion;
  if (typeof version !== "number" || version > BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: "Este backup foi criado por uma versão mais nova do SmartDex.",
    };
  }

  const result = backupSchema.safeParse(migrateBackup(json));
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.length ? ` (campo ${issue.path.join(".")})` : "";
    return { ok: false, error: `Backup inválido${where}.` };
  }

  const collections: ParsedBackup["collections"] = {};
  const ignoredGames: string[] = [];
  for (const [gameId, collection] of Object.entries(result.data.collections)) {
    if (!isCollectionId(gameId)) {
      ignoredGames.push(gameId);
      continue;
    }
    const caught = new Set(collection.caught);
    const owned =
      version < 4 && !isTrackerId(gameId)
        ? new Set([...caught, ...(collection.owned ?? [])])
        : new Set(collection.owned ?? caught);
    const forms = mergeOwnedForms({}, collection.forms ?? {}, owned);
    const knownForms = mergeOwnedForms(
      collection.knownForms ?? {},
      forms,
      new Set([...caught, ...owned]),
    );
    collections[gameId] = {
      caught: [...caught].sort((a, b) => a - b),
      owned: [...owned].sort((a, b) => a - b),
      ...(Object.keys(forms).length > 0 && { forms }),
      ...(Object.keys(knownForms).length > 0 && { knownForms }),
      updatedAt: collection.updatedAt ?? result.data.exportedAt,
    };
  }

  return {
    ok: true,
    backup: {
      collections,
      preferences: result.data.preferences,
      exportedAt: result.data.exportedAt,
      ignoredGames,
    },
  };
}

export function backupFileName(now = new Date()): string {
  return `smartdex-backup-${now.toISOString().slice(0, 10)}.json`;
}
