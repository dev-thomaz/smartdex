import "server-only";

import {
  COLLECTION_IDS,
  COLLECTION_TRACKERS,
  getGameVersionGroup,
  isTrackerId,
  VERSION_GROUPS,
  type CollectionId,
} from "@/features/games/config";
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
      const dexes = group.pokedexes.map(({ id, label }) => ({
        id,
        label,
        speciesIds: entries.filter((entry) => inDex(entry, id)).map((entry) => entry.id),
      }));
      if (hasOutsideDex) dexes.push({ id: ALL_DEX, label: "Todos compatíveis", speciesIds });
      const formIds = entries.flatMap((entry) =>
        entry.hasLearnset && regionalSpecies.has(entry.id) ? entry.forms.map(({ id }) => id) : [],
      );
      return [group.id, { speciesIds, dexes, formIds } satisfies ComparisonCatalog];
    }),
  );

  return Object.fromEntries(
    COLLECTION_IDS.map((id) => {
      if (!isTrackerId(id)) return [id, byVersionGroup[getGameVersionGroup(id).id]];
      const tracker = COLLECTION_TRACKERS[id];
      const speciesIds = getTrackerDex(id).species.map((entry) => entry.id);
      return [
        id,
        {
          speciesIds,
          dexes: [
            {
              id: tracker.dex,
              label: tracker.dex === "national" ? "Pokédex Nacional" : "Espécies lançadas",
              speciesIds,
            },
          ],
        } satisfies ComparisonCatalog,
      ];
    }),
  ) as Record<CollectionId, ComparisonCatalog>;
}
