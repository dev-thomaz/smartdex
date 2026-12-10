import type { CollectionSpecies } from "@/types/domain";

/** Species owned in the source and compatible with, but unmarked in, the destination. */
export function compareCollections(
  species: readonly CollectionSpecies[],
  destinationDex: ReadonlySet<number>,
  destinationCaught: ReadonlySet<number>,
  sourceDex: ReadonlySet<number>,
  sourceCaught: ReadonlySet<number>,
): CollectionSpecies[] {
  return species.filter(
    ({ id }) =>
      sourceCaught.has(id) &&
      sourceDex.has(id) &&
      destinationDex.has(id) &&
      !destinationCaught.has(id),
  );
}
