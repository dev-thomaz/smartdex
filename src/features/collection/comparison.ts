import type { CollectionForm, CollectionSpecies, OwnedForms } from "@/types/domain";

export interface ComparisonCatalog {
  coverPokemonId: number | null;
  speciesIds: number[];
  dexes: { id: string; speciesIds: number[] }[];
  formIds?: number[];
}

/** Species registered in the source and missing from the selected destination dex. */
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

export type ComparisonMatch = CollectionSpecies & {
  form?: CollectionForm;
  available: boolean;
  compatible: boolean;
};

export function comparisonMatches(
  species: readonly CollectionSpecies[],
  owned: ReadonlySet<number>,
  ownedForms: OwnedForms,
  knownForms: OwnedForms,
  sourceForms: ReadonlySet<number>,
  destinationForms: ReadonlySet<number>,
): ComparisonMatch[] {
  return species.flatMap((entry) => {
    const available = owned.has(entry.id);
    const generic = { ...entry, available, compatible: true };
    if (!entry.forms) return [generic];

    const current = ownedForms[entry.id] ?? [];
    const known = knownForms[entry.id] ?? current;
    const recorded = entry.forms.filter(({ id }) => known.includes(id));
    if (recorded.length > 0 && (current.length > 0 || !available || recorded.length === 1)) {
      return recorded.map((form) => ({
        ...entry,
        form,
        available: available && (current.length === 0 || current.includes(form.id)),
        compatible: destinationForms.has(form.id),
      }));
    }

    const supported = entry.forms.filter(({ id }) => sourceForms.has(id));
    if (supported.length !== 1) return [generic];
    const [form] = supported;
    return [{ ...entry, form, available, compatible: destinationForms.has(form.id) }];
  });
}
