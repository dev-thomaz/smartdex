import type { CollectionForm, CollectionSpecies, OwnedForms } from "@/types/domain";

export interface ComparisonCatalog {
  speciesIds: number[];
  dexes: { id: string; label: string; speciesIds: number[] }[];
  formIds?: number[];
}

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

type FormMatch = CollectionSpecies & { form?: CollectionForm };

export function compareHomeForms(
  species: readonly CollectionSpecies[],
  owned: OwnedForms,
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
    const forms = entry.forms.filter(({ id }) => owned[entry.id]?.includes(id));
    if (forms.length === 0) unspecified.push(entry);
    for (const form of forms) {
      const result = destinationForms.has(form.id) ? matches : unconfirmed;
      result.push({ ...entry, form });
    }
  }
  return { matches, unspecified, unconfirmed };
}
