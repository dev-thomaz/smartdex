import "server-only";

import {
  COLLECTION_IDS,
  getGame,
  isTrackerId,
  VERSION_GROUPS,
  type CollectionId,
} from "@/features/games/config";
import { getCatalog } from "@/features/pokedex/catalog";

import { getTrackerDex } from "./catalog";

export function getComparisonDexes(): Record<CollectionId, number[]> {
  const byVersionGroup = new Map(
    Object.keys(VERSION_GROUPS).map((group) => [
      group,
      getCatalog(group).entries.map(({ id }) => id),
    ]),
  );
  return Object.fromEntries(
    COLLECTION_IDS.map((id) => [
      id,
      isTrackerId(id)
        ? getTrackerDex(id).species.map((entry) => entry.id)
        : (byVersionGroup.get(getGame(id).versionGroup) ?? []),
    ]),
  ) as Record<CollectionId, number[]>;
}
