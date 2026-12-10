import "server-only";

import collectionData from "@/data/generated/collections.json";
import { COLLECTION_TRACKERS, type TrackerId } from "@/features/games/config";
import type { CollectionCatalog } from "@/types/domain";

export const collectionCatalog: CollectionCatalog = collectionData;

const goSpeciesIds = new Set(collectionCatalog.goReleased.speciesIds);
const goSpecies = collectionCatalog.species.filter(({ id }) => goSpeciesIds.has(id));

export function getTrackerDex(id: TrackerId) {
  return COLLECTION_TRACKERS[id].dex === "national"
    ? { species: collectionCatalog.species }
    : { species: goSpecies, asOf: collectionCatalog.goReleased.asOf };
}
