"use client";

import { create } from "zustand";

import type { BackupCollection } from "@/features/collection/backup";
import { mergeOwnedForms } from "@/features/collection/forms";
import { isCollectionId, type CollectionId } from "@/features/games/config";
import {
  readAllCollections,
  writeCollection,
  writeCollections,
  type StoredCollection,
} from "@/lib/storage/db";
import type { OwnedForms } from "@/types/domain";

export type HydrationStatus = "idle" | "loading" | "ready" | "error";

const EMPTY: ReadonlySet<number> = new Set();

let hydration: Promise<void> | null = null;

interface CollectionState {
  status: HydrationStatus;
  /** Last persistence error, shown to the user. */
  error: string | null;
  caught: Partial<Record<CollectionId, ReadonlySet<number>>>;
  forms: Partial<Record<CollectionId, OwnedForms>>;
  updatedAt: Partial<Record<CollectionId, string>>;
  hydrate: () => Promise<void>;
  setCaught: (game: CollectionId, speciesId: number, caught: boolean) => Promise<void>;
  toggle: (game: CollectionId, speciesId: number) => Promise<void>;
  toggleForm: (game: CollectionId, speciesId: number, formId: number) => Promise<void>;
  importCollections: (
    collections: Partial<Record<CollectionId, BackupCollection>>,
    mode: "merge" | "replace",
  ) => Promise<void>;
  snapshot: () => Partial<Record<CollectionId, BackupCollection>>;
  clearError: () => void;
}

function persistError(error: unknown): string {
  console.error(error);
  return "Não foi possível salvar no armazenamento local do navegador.";
}

export const useCollectionStore = create<CollectionState>()((set, get) => {
  async function saveCollection(
    game: CollectionId,
    caught: ReadonlySet<number>,
    forms: OwnedForms,
  ) {
    const updatedAt = new Date().toISOString();
    set((state) => ({
      caught: { ...state.caught, [game]: caught },
      forms: { ...state.forms, [game]: forms },
      updatedAt: { ...state.updatedAt, [game]: updatedAt },
    }));
    try {
      await writeCollection({ gameId: game, caught: [...caught], forms, updatedAt });
    } catch (error) {
      set({ error: persistError(error) });
    }
  }

  return {
    status: "idle",
    error: null,
    caught: {},
    forms: {},
    updatedAt: {},

    hydrate() {
      hydration ??= (async () => {
        set({ status: "loading" });
        try {
          const stored = await readAllCollections();
          const caught: CollectionState["caught"] = {};
          const forms: CollectionState["forms"] = {};
          const updatedAt: CollectionState["updatedAt"] = {};
          for (const item of stored) {
            if (!isCollectionId(item.gameId)) continue;
            caught[item.gameId] = new Set(item.caught);
            forms[item.gameId] = item.forms ?? {};
            updatedAt[item.gameId] = item.updatedAt;
          }
          set({ status: "ready", caught, forms, updatedAt });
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

    async setCaught(game, speciesId, isCaught) {
      // Never write before stored data is loaded, or we would overwrite it.
      await get().hydrate();
      const current = get().caught[game] ?? EMPTY;
      if (current.has(speciesId) === isCaught) return;
      const next = new Set(current);
      const forms = { ...get().forms[game] };
      if (isCaught) next.add(speciesId);
      else {
        next.delete(speciesId);
        delete forms[speciesId];
      }
      await saveCollection(game, next, forms);
    },

    async toggle(game, speciesId) {
      await get().hydrate();
      const isCaught = (get().caught[game] ?? EMPTY).has(speciesId);
      await get().setCaught(game, speciesId, !isCaught);
    },

    async toggleForm(game, speciesId, formId) {
      await get().hydrate();
      const caught = new Set(get().caught[game]);
      const forms = { ...get().forms[game] };
      const selected = new Set(forms[speciesId]);
      if (selected.has(formId)) selected.delete(formId);
      else selected.add(formId);
      if (selected.size > 0) {
        forms[speciesId] = [...selected];
        caught.add(speciesId);
      } else {
        delete forms[speciesId];
        caught.delete(speciesId);
      }
      await saveCollection(game, caught, forms);
    },

    async importCollections(collections, mode) {
      await get().hydrate();
      const now = new Date().toISOString();
      const nextCaught = { ...get().caught };
      const nextForms = { ...get().forms };
      const nextUpdated = { ...get().updatedAt };
      const toWrite: StoredCollection[] = [];
      for (const [gameId, incoming] of Object.entries(collections)) {
        if (!isCollectionId(gameId) || !incoming) continue;
        const base = mode === "merge" ? (nextCaught[gameId] ?? EMPTY) : EMPTY;
        const merged = new Set([...base, ...incoming.caught]);
        const forms = mergeOwnedForms(
          mode === "merge" ? (nextForms[gameId] ?? {}) : {},
          incoming.forms ?? {},
          merged,
        );
        nextCaught[gameId] = merged;
        nextForms[gameId] = forms;
        nextUpdated[gameId] = now;
        toWrite.push({ gameId, caught: [...merged], forms, updatedAt: now });
      }
      set({ caught: nextCaught, forms: nextForms, updatedAt: nextUpdated });
      try {
        await writeCollections(toWrite);
      } catch (error) {
        set({ error: persistError(error) });
        throw error;
      }
    },

    snapshot() {
      const { caught, forms, updatedAt } = get();
      const result: Partial<Record<CollectionId, BackupCollection>> = {};
      for (const [gameId, set] of Object.entries(caught)) {
        if (!isCollectionId(gameId) || !set) continue;
        result[gameId] = {
          caught: [...set],
          ...(forms[gameId] && { forms: forms[gameId] }),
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

export function useIsCaught(game: CollectionId, speciesId: number): boolean {
  return useCollectionStore((state) => (state.caught[game] ?? EMPTY).has(speciesId));
}

/** Test helper: reset in-memory state and forget the hydration promise. */
export function resetCollectionStore(): void {
  hydration = null;
  useCollectionStore.setState({
    status: "idle",
    error: null,
    caught: {},
    forms: {},
    updatedAt: {},
  });
}
