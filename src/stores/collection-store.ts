"use client";

import { create } from "zustand";

import type { BackupCollection } from "@/features/collection/backup";
import { hasTransferDuplicate, mergeOwnedForms } from "@/features/collection/forms";
import { isCollectionId, POKEMON_HOME_ID, type CollectionId } from "@/features/games/config";
import { readAllCollections, updateCollections, type StoredCollection } from "@/lib/storage/db";
import type { OwnedForms, OwnedPokemon } from "@/types/domain";

export type HydrationStatus = "idle" | "loading" | "ready" | "error";

const EMPTY: ReadonlySet<number> = new Set();
let hydration: Promise<void> | null = null;

interface CollectionRecord extends StoredCollection {
  gameId: CollectionId;
  owned: number[];
  forms: OwnedForms;
  knownForms: OwnedForms;
}

interface CollectionState {
  status: HydrationStatus;
  error: string | null;
  caught: Partial<Record<CollectionId, ReadonlySet<number>>>;
  owned: Partial<Record<CollectionId, ReadonlySet<number>>>;
  forms: Partial<Record<CollectionId, OwnedForms>>;
  knownForms: Partial<Record<CollectionId, OwnedForms>>;
  updatedAt: Partial<Record<CollectionId, string>>;
  hydrate: () => Promise<void>;
  setCaught: (game: CollectionId, speciesId: number, caught: boolean) => Promise<void>;
  toggle: (game: CollectionId, speciesId: number) => Promise<void>;
  toggleOwned: (game: CollectionId, speciesId: number, formId?: number) => Promise<void>;
  setOwned: (game: CollectionId, pokemon: OwnedPokemon, present: boolean) => Promise<void>;
  registerOwned: (game: CollectionId, speciesIds: readonly number[]) => Promise<number>;
  transferOwned: (
    source: CollectionId,
    destination: CollectionId,
    pokemon: readonly OwnedPokemon[],
  ) => Promise<void>;
  clearCollection: (game: CollectionId) => Promise<void>;
  importCollections: (
    collections: Partial<Record<CollectionId, BackupCollection>>,
    mode: "merge" | "replace",
  ) => Promise<void>;
  snapshot: () => Partial<Record<CollectionId, BackupCollection>>;
  clearError: () => void;
}

function readRecord(gameId: CollectionId, stored?: StoredCollection): CollectionRecord {
  const caught = [...(stored?.caught ?? [])];
  return {
    gameId,
    caught,
    owned: [...(stored?.owned ?? caught)],
    forms: { ...stored?.forms },
    knownForms: { ...(stored?.knownForms ?? stored?.forms) },
    updatedAt: stored?.updatedAt ?? "",
  };
}

function setRegistration(record: CollectionRecord, id: number, caught: boolean) {
  const registered = new Set(record.caught);
  if (caught) registered.add(id);
  else registered.delete(id);
  record.caught = [...registered];
}

function hasOwned(record: CollectionRecord, { speciesId, formId }: OwnedPokemon) {
  const forms = record.forms[speciesId] ?? [];
  return formId === undefined ? record.owned.includes(speciesId) : forms.includes(formId);
}

function setOwnership(
  record: CollectionRecord,
  { speciesId, formId }: OwnedPokemon,
  present: boolean,
) {
  const owned = new Set(record.owned);
  const forms = new Set(record.forms[speciesId]);
  if (formId !== undefined) {
    record.knownForms[speciesId] = [...new Set([...(record.knownForms[speciesId] ?? []), formId])];
    if (present) forms.add(formId);
    else forms.delete(formId);
  } else if (!present) {
    forms.clear();
  }

  if (forms.size > 0) record.forms[speciesId] = [...forms];
  else delete record.forms[speciesId];
  if (present || forms.size > 0) owned.add(speciesId);
  else owned.delete(speciesId);
  record.owned = [...owned];
  if (present) setRegistration(record, speciesId, true);
}

export class TransferConflict extends Error {
  constructor(
    readonly pokemon: OwnedPokemon,
    readonly reason: "source-unavailable" | "destination-duplicate",
  ) {
    super("A posse de um Pokémon mudou. Revise os selecionados e tente novamente.");
  }
}

export const useCollectionStore = create<CollectionState>()((set, get) => {
  function apply(records: CollectionRecord[]) {
    set((state) => {
      const caught = { ...state.caught };
      const owned = { ...state.owned };
      const forms = { ...state.forms };
      const knownForms = { ...state.knownForms };
      const updatedAt = { ...state.updatedAt };
      for (const record of records) {
        caught[record.gameId] = new Set(record.caught);
        owned[record.gameId] = new Set(record.owned);
        forms[record.gameId] = record.forms;
        knownForms[record.gameId] = record.knownForms;
        updatedAt[record.gameId] = record.updatedAt;
      }
      return { caught, owned, forms, knownForms, updatedAt };
    });
  }

  async function mutate(
    ids: CollectionId[],
    change: (records: CollectionRecord[]) => CollectionRecord[],
    fallback = false,
  ) {
    await get().hydrate();
    const updatedAt = new Date().toISOString();
    const readRecords = (current: (StoredCollection | undefined)[]) =>
      ids.map((id, index) => readRecord(id, current[index]));
    const update = (current: (StoredCollection | undefined)[]) => {
      try {
        return change(readRecords(current)).map((record) => ({ ...record, updatedAt }));
      } catch (error) {
        if (error instanceof TransferConflict) apply(readRecords(current));
        throw error;
      }
    };
    try {
      const records = await updateCollections(ids, update);
      apply(records);
    } catch (error) {
      if (error instanceof TransferConflict) throw error;
      console.error(error);
      set({ error: "Não foi possível salvar no armazenamento local do navegador." });
      if (!fallback)
        throw new Error("A alteração não pôde ser salva neste navegador.", { cause: error });
      const snapshot = get().snapshot();
      apply(
        update(
          ids.map((gameId) => {
            const item = snapshot[gameId];
            return item && { ...item, gameId };
          }),
        ),
      );
    }
  }

  return {
    status: "idle",
    error: null,
    caught: {},
    owned: {},
    forms: {},
    knownForms: {},
    updatedAt: {},

    hydrate() {
      hydration ??= (async () => {
        set({ status: "loading" });
        try {
          const stored = await readAllCollections();
          apply(
            stored.flatMap((item) =>
              isCollectionId(item.gameId) ? [readRecord(item.gameId, item)] : [],
            ),
          );
          set({ status: "ready" });
        } catch (error) {
          console.error(error);
          set({
            status: "error",
            error: "O armazenamento local não está disponível. Seu progresso não será salvo.",
          });
        }
      })();
      return hydration;
    },

    async setCaught(game, speciesId, caught) {
      await mutate(
        [game],
        ([record]) => {
          if (record.caught.includes(speciesId) === caught) return [];
          if (caught) setOwnership(record, { speciesId }, true);
          else setRegistration(record, speciesId, false);
          return [record];
        },
        true,
      );
    },

    async toggle(game, speciesId) {
      await mutate(
        [game],
        ([record]) => {
          if (record.caught.includes(speciesId)) setRegistration(record, speciesId, false);
          else setOwnership(record, { speciesId }, true);
          return [record];
        },
        true,
      );
    },

    async toggleOwned(game, speciesId, formId) {
      await mutate(
        [game],
        ([record]) => {
          const pokemon = { speciesId, formId };
          setOwnership(record, pokemon, !hasOwned(record, pokemon));
          return [record];
        },
        true,
      );
    },

    async setOwned(game, pokemon, present) {
      await mutate(
        [game],
        ([record]) => {
          setOwnership(record, pokemon, present);
          return [record];
        },
        true,
      );
    },

    async registerOwned(game, speciesIds) {
      if (speciesIds.length === 0) return 0;
      let added = 0;
      await mutate([game], ([record]) => {
        const owned = new Set(record.owned);
        const registered = new Set(record.caught);
        const previousCount = registered.size;
        for (const id of speciesIds) {
          if (owned.has(id)) registered.add(id);
        }
        added = registered.size - previousCount;
        record.caught = [...registered];
        return [record];
      });
      return added;
    },

    async transferOwned(source, destination, pokemon) {
      if (source === destination || pokemon.length === 0) return;
      await mutate([source, destination], ([from, to]) => {
        const registeredAtDestination = new Set(to.caught);
        for (const item of pokemon) {
          const sourceForms = from.forms[item.speciesId];
          const destinationForms = to.forms[item.speciesId];
          const hasSource = sourceForms?.length
            ? item.formId !== undefined && hasOwned(from, item)
            : from.owned.includes(item.speciesId);
          if (!hasSource) throw new TransferConflict(item, "source-unavailable");
          if (
            (destination === POKEMON_HOME_ID || registeredAtDestination.has(item.speciesId)) &&
            hasTransferDuplicate(to.owned.includes(item.speciesId), destinationForms, item.formId)
          ) {
            throw new TransferConflict(item, "destination-duplicate");
          }
          setOwnership(from, item, false);
          setOwnership(to, item, true);
        }
        return [from, to];
      });
    },

    async clearCollection(game) {
      await mutate([game], () => [readRecord(game)]);
    },

    async importCollections(collections, mode) {
      const ids = Object.keys(collections).filter(isCollectionId);
      if (ids.length === 0) return;
      await mutate(ids, (records) =>
        records.flatMap((record) => {
          const incoming = collections[record.gameId];
          if (!incoming) return [];
          const merge = mode === "merge";
          const caught = new Set([...(merge ? record.caught : []), ...incoming.caught]);
          const incomingOwned = incoming.owned ?? incoming.caught;
          const owned = new Set([...(merge ? record.owned : []), ...incomingOwned]);
          const forms = mergeOwnedForms(merge ? record.forms : {}, incoming.forms ?? {}, owned);
          const species = new Set([...caught, ...owned]);
          const importedForms = mergeOwnedForms(incoming.knownForms ?? {}, forms, species);
          return [
            {
              ...record,
              caught: [...caught],
              owned: [...owned],
              forms,
              knownForms: mergeOwnedForms(merge ? record.knownForms : {}, importedForms, species),
            },
          ];
        }),
      );
    },

    snapshot() {
      const { caught, owned, forms, knownForms, updatedAt } = get();
      const result: Partial<Record<CollectionId, BackupCollection>> = {};
      for (const [gameId, set] of Object.entries(caught)) {
        if (!isCollectionId(gameId) || !set) continue;
        result[gameId] = {
          caught: [...set],
          owned: [...(owned[gameId] ?? EMPTY)],
          ...(forms[gameId] && { forms: forms[gameId] }),
          ...(knownForms[gameId] && { knownForms: knownForms[gameId] }),
          updatedAt: updatedAt[gameId] ?? new Date().toISOString(),
        };
      }
      return result;
    },

    clearError() {
      set({ error: null });
    },
  };
});

export function useCaughtSet(game: CollectionId): ReadonlySet<number> {
  return useCollectionStore((state) => state.caught[game] ?? EMPTY);
}

export function useOwnedSet(game: CollectionId): ReadonlySet<number> {
  return useCollectionStore((state) => state.owned[game] ?? EMPTY);
}

export function useIsCaught(game: CollectionId, speciesId: number): boolean {
  return useCollectionStore((state) => (state.caught[game] ?? EMPTY).has(speciesId));
}

export function useIsOwned(game: CollectionId, speciesId: number, formId?: number): boolean {
  return useCollectionStore((state) =>
    formId === undefined
      ? (state.owned[game] ?? EMPTY).has(speciesId)
      : (state.forms[game]?.[speciesId]?.includes(formId) ?? false),
  );
}

/** Test helper: forget loaded collections and hydrate again on the next read. */
export function resetCollectionStore(): void {
  hydration = null;
  useCollectionStore.setState({
    status: "idle",
    error: null,
    caught: {},
    owned: {},
    forms: {},
    knownForms: {},
    updatedAt: {},
  });
}
