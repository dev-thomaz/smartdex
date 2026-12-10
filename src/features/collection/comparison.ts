import type { CollectionForm, CollectionSpecies, OwnedForms } from "@/types/domain";

export interface ComparisonCatalog {
  coverPokemonId: number | null;
  speciesIds: number[];
  dexes: { id: string; speciesIds: number[] }[];
  formIds?: number[];
}

/** Species owned in the source and compatible with, but unmarked in, the destination. */
export function compareCollections(
  species: readonly CollectionSpecies[],
  destinationDex: ReadonlySet<number>,
  destinationCaught: ReadonlySet<number>,
  sourceDex: ReadonlySet<number>,
  sourceOwned: ReadonlySet<number>,
): CollectionSpecies[] {
  return species.filter(
    ({ id }) =>
      sourceOwned.has(id) &&
      sourceDex.has(id) &&
      destinationDex.has(id) &&
      !destinationCaught.has(id),
  );
}

type FormMatch = CollectionSpecies & { form?: CollectionForm };

export function compareOwnedForms(
  species: readonly CollectionSpecies[],
  owned: OwnedForms,
  sourceForms: ReadonlySet<number>,
  destinationForms: ReadonlySet<number>,
): { matches: FormMatch[]; unspecified: CollectionSpecies[]; unconfirmed: FormMatch[] } {
  const matches: FormMatch[] = [];
  const unspecified: CollectionSpecies[] = [];
  const unconfirmed: FormMatch[] = [];

  for (const entry of species) {
    if (!entry.forms) {
      matches.push(entry);
      continue;
    }
    const recorded = owned[entry.id];
    const possible = entry.forms.filter(({ id }) => sourceForms.has(id));
    const forms = recorded?.length
      ? entry.forms.filter(({ id }) => recorded.includes(id))
      : possible.length === 1
        ? possible
        : [];
    if (forms.length === 0) unspecified.push(entry);
    for (const form of forms) {
      const result = destinationForms.has(form.id) ? matches : unconfirmed;
      result.push({ ...entry, form });
    }
  }
  return { matches, unspecified, unconfirmed };
}
