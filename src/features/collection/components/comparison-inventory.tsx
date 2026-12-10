"use client";

import { ChevronDown, Package } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { getCollectionLabel, type CollectionId } from "@/features/games/config";
import { SearchField } from "@/features/pokedex/components/pokedex-toolbar";
import { ALL_DEX, matchesQuery } from "@/features/pokedex/filters";
import { useCollectionStore, useOwnedSet } from "@/stores/collection-store";
import type { CollectionSpecies, OwnedForms } from "@/types/domain";

import { CollectionSpeciesList } from "./collection-species-list";

const emptyForms: OwnedForms = {};

export function ComparisonInventory({
  game,
  side,
  species,
  dex,
  validForms,
}: {
  game: CollectionId;
  side: string;
  species: readonly CollectionSpecies[];
  dex: ReadonlySet<number>;
  validForms?: number[];
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const filter = useDeferredValue(query);
  const owned = useOwnedSet(game);
  const forms = useCollectionStore((state) => state.forms[game] ?? emptyForms);
  const toggle = useCollectionStore((state) => state.toggleOwned);
  const allowed = validForms && new Set(validForms);
  const entries = open
    ? species.flatMap((entry) => {
        if (!dex.has(entry.id)) return [];
        const regional = entry.forms?.filter((form) => !allowed || allowed.has(form.id));
        const hits =
          matchesQuery(entry, ALL_DEX, filter) ||
          regional?.some((form) =>
            matchesQuery(
              { id: entry.id, name: `${entry.name} ${form.label}`, slug: form.slug },
              ALL_DEX,
              filter,
            ),
          );
        return hits ? [{ ...entry, forms: regional?.length ? regional : undefined }] : [];
      })
    : [];

  return (
    <details
      className="rounded-2xl border bg-card"
      onToggle={(event) => {
        if (event.target === event.currentTarget) setOpen(event.currentTarget.open);
      }}
    >
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl px-4 py-2 text-sm outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <Package className="size-4 shrink-0" aria-hidden="true" />
        <span className="flex-1">
          <span className="font-semibold">Editar Tenho agora · {side}</span>
          <span className="ml-2 text-muted-foreground">{getCollectionLabel(game).name}</span>
        </span>
        <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
      </summary>
      {open && (
        <div className="flex flex-col gap-3 border-t p-4">
          <SearchField game={game} value={query} onChange={setQuery} />
          {entries.length ? (
            <CollectionSpeciesList
              key={filter}
              species={entries}
              tracking={{
                caught: owned,
                statusLabel: "na coleção",
                onToggle: (id) => void toggle(game, id),
                regional: { owned: forms, onToggle: (id, formId) => void toggle(game, id, formId) },
              }}
            />
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              Nenhum Pokémon encontrado.
            </p>
          )}
        </div>
      )}
    </details>
  );
}
