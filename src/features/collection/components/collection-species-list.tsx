"use client";

import { Check, Plus } from "lucide-react";
import { useState } from "react";

import { PokemonArtwork } from "@/components/pokemon/pokemon-artwork";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/features/pokedex/filters";
import { cn } from "@/lib/utils";
import type { CollectionSpecies } from "@/types/domain";

const PAGE_SIZE = 48;
const row = "flex w-full items-center gap-3 rounded-xl border bg-card p-2.5 text-left sm:px-3";

export function CollectionSpeciesList({
  species,
  tracking,
}: {
  species: readonly CollectionSpecies[];
  tracking?: { caught: ReadonlySet<number>; onToggle: (id: number) => void };
}) {
  const [limit, setLimit] = useState(PAGE_SIZE);

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {species.slice(0, limit).map(({ id, name, artId }) => {
          const contents = (
            <>
              <PokemonArtwork pokemonId={artId} name="" size={48} className="size-12 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="tabular text-xs text-muted-foreground">{formatNumber(id)}</span>
                <span className="font-semibold">{name}</span>
              </span>
            </>
          );
          const caught = tracking?.caught.has(id) ?? false;
          return (
            <li key={id}>
              {tracking ? (
                <button
                  type="button"
                  aria-label={`${name} obtido`}
                  aria-pressed={caught}
                  onClick={() => tracking.onToggle(id)}
                  className={cn(
                    row,
                    "h-full hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring",
                    caught && "border-caught",
                  )}
                >
                  {contents}
                  {caught ? (
                    <Check className="size-5 shrink-0 text-caught" aria-hidden="true" />
                  ) : (
                    <Plus className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                </button>
              ) : (
                <div className={cn(row, "h-full")}>{contents}</div>
              )}
            </li>
          );
        })}
      </ul>
      {limit < species.length && (
        <Button
          variant="outline"
          className="min-h-11 self-center"
          onClick={() => setLimit(limit + PAGE_SIZE)}
        >
          Mostrar mais Pokémon
        </Button>
      )}
    </div>
  );
}
