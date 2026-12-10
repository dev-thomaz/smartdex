import "server-only";

import {
  COLLECTION_IDS,
  COLLECTION_TRACKERS,
  getGameVersionGroup,
  isTrackerId,
  VERSION_GROUPS,
  type CollectionId,
} from "@/features/games/config";
import { getLibraryGame } from "@/features/library/library";
import { getCatalog } from "@/features/pokedex/catalog";
import { ALL_DEX, inDex } from "@/features/pokedex/filters";

import { collectionCatalog, getTrackerDex } from "./catalog";
import type { ComparisonCatalog } from "./comparison";

export function getComparisonCatalogs(): Record<CollectionId, ComparisonCatalog> {
  const regionalSpecies = new Set(
    collectionCatalog.species.filter(({ forms }) => forms).map(({ id }) => id),
  );
  const byVersionGroup = Object.fromEntries(
    Object.values(VERSION_GROUPS).map((group) => {
      const { entries, hasOutsideDex } = getCatalog(group.id);
      const speciesIds = entries.map(({ id }) => id);
      const dexes = group.pokedexes.map(({ id }) => ({
        id,
        speciesIds: entries.filter((entry) => inDex(entry, id)).map((entry) => entry.id),
      }));
      if (hasOutsideDex) dexes.push({ id: ALL_DEX, speciesIds });
      const formIds = entries.flatMap((entry) =>
        entry.hasLearnset && regionalSpecies.has(entry.id) ? entry.forms.map(({ id }) => id) : [],
      );
      return [group.id, { speciesIds, dexes, formIds }] as const;
    }),
  );

  return Object.fromEntries(
    COLLECTION_IDS.map((id) => {
      if (!isTrackerId(id)) {
        return [
          id,
          {
            ...byVersionGroup[getGameVersionGroup(id).id],
            coverPokemonId: getLibraryGame(id)?.coverPokemonId ?? null,
          } satisfies ComparisonCatalog,
        ];
      }
      const tracker = COLLECTION_TRACKERS[id];
      const { species } = getTrackerDex(id);
      const speciesIds = species.map((entry) => entry.id);
      return [
        id,
        {
          coverPokemonId: tracker.coverPokemonId,
          speciesIds,
          dexes: [{ id: tracker.dex, speciesIds }],
          ...(tracker.trackForms && {
            formIds: species.flatMap(({ forms }) => forms?.map((form) => form.id) ?? []),
          }),
        } satisfies ComparisonCatalog,
      ];
    }),
  ) as Record<CollectionId, ComparisonCatalog>;
}
