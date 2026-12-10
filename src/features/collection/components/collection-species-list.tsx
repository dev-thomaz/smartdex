"use client";

import { Check, ChevronDown, Plus } from "lucide-react";
import { useState } from "react";

import { PokemonArtwork } from "@/components/pokemon/pokemon-artwork";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/features/pokedex/filters";
import { cn } from "@/lib/utils";
import type { CollectionForm, CollectionSpecies, OwnedForms } from "@/types/domain";

import type { ComparisonMatch } from "../comparison";

const PAGE_SIZE = 48;
const row = "flex w-full items-center gap-3 rounded-xl border bg-card p-2.5 text-left sm:px-3";

export type CollectionListEntry = CollectionSpecies & { form?: CollectionForm };

export function collectionEntryKey(entry: CollectionListEntry): number {
  return entry.form?.id ?? entry.id;
}

export function CollectionSpeciesList({
  species,
  tracking,
  selection,
}: {
  species: readonly CollectionListEntry[];
  tracking?: {
    caught: ReadonlySet<number>;
    onToggle: (id: number) => void;
    statusLabel?: string;
    regional?: { owned: OwnedForms; onToggle: (id: number, formId: number) => void };
  };
  selection?: {
    ids: ReadonlySet<number>;
    matches: ReadonlyMap<number, ComparisonMatch>;
    alreadyInHome: ReadonlySet<number>;
    onToggle: (id: number) => void;
    onToggleAvailable: (match: ComparisonMatch) => void;
    disabled?: boolean;
  };
}) {
  const [limit, setLimit] = useState(PAGE_SIZE);

  return (
    <div className="flex flex-col gap-4">
      <ul
        className={
          selection
            ? "grid gap-2 lg:grid-cols-2"
            : "grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        }
      >
        {species.slice(0, limit).map(({ id, name, artId, form, forms }) => {
          const key = form?.id ?? id;
          const match = selection?.matches.get(key);
          const alreadyInHome = selection?.alreadyInHome.has(key);
          const regional = tracking?.regional;
          const caught = tracking?.caught.has(id) ?? false;
          const owned =
            forms?.filter(({ id: formId }) => regional?.owned[id]?.includes(formId)) ?? [];
          const unspecified = Boolean(regional && forms && caught && owned.length === 0);
          const label =
            form?.label ?? (owned.length ? owned.map((item) => item.label).join(" · ") : undefined);
          const contents = (
            <>
              <PokemonArtwork
                pokemonId={form?.id ?? owned[0]?.id ?? artId}
                name=""
                size={48}
                className="size-12 shrink-0"
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="tabular text-xs text-muted-foreground">{formatNumber(id)}</span>
                <span className="font-semibold">{name}</span>
                {label && <span className="text-xs text-muted-foreground">{label}</span>}
                {match && !match.compatible && (
                  <span className="text-xs text-muted-foreground">
                    Forma sem registro no destino
                  </span>
                )}
                {alreadyInHome && (
                  <span className="text-xs text-muted-foreground">Já está no Pokémon HOME</span>
                )}
              </span>
            </>
          );
          if (tracking && regional && forms) {
            return (
              <li key={id}>
                <details className={cn("rounded-xl border bg-card", caught && "border-caught")}>
                  <summary
                    className={cn(
                      row,
                      "cursor-pointer border-0 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring [&::-webkit-details-marker]:hidden",
                    )}
                  >
                    {contents}
                    <span className="text-xs font-medium text-muted-foreground">
                      {unspecified ? "Forma a informar" : "Formas"}
                    </span>
                    <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
                  </summary>
                  <div className="flex flex-col gap-1 border-t p-2">
                    {forms.map((item) => {
                      const checked = owned.some(({ id }) => id === item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-label={`${name} ${item.label} ${tracking.statusLabel ?? "obtido"}`}
                          aria-pressed={checked}
                          onClick={() => regional.onToggle(id, item.id)}
                          className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-left text-sm font-medium outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring"
                        >
                          <PokemonArtwork
                            pokemonId={item.id}
                            name=""
                            size={32}
                            className="size-8 shrink-0"
                          />
                          <span className="flex-1">{item.label}</span>
                          {checked ? (
                            <Check className="size-4 shrink-0 text-caught" aria-hidden="true" />
                          ) : (
                            <Plus
                              className="size-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                    {unspecified && (
                      <Button
                        variant="ghost"
                        className="min-h-11 justify-start"
                        onClick={() => tracking.onToggle(id)}
                      >
                        Remover marcação sem forma
                      </Button>
                    )}
                  </div>
                </details>
              </li>
            );
          }
          if (selection && match) {
            const displayName = form ? `${name} (${form.label})` : name;
            const selected = selection.ids.has(key);
            return (
              <li
                key={key}
                className={cn(
                  "flex items-center gap-1 rounded-xl border bg-card p-1.5",
                  selected && "border-caught bg-accent",
                )}
              >
                <button
                  type="button"
                  aria-label={`Selecionar ${displayName}`}
                  aria-pressed={selected}
                  disabled={
                    selection.disabled || !match.available || !match.compatible || alreadyInHome
                  }
                  onClick={() => selection.onToggle(key)}
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring enabled:hover:bg-accent disabled:opacity-65"
                >
                  {selected ? (
                    <Check className="size-4 shrink-0 text-caught" aria-hidden="true" />
                  ) : (
                    <span
                      className="size-4 shrink-0 rounded border border-muted-foreground"
                      aria-hidden="true"
                    />
                  )}
                  {contents}
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  aria-pressed={match.available}
                  aria-label={`${match.available ? "Desmarcar" : "Marcar"} ${displayName} ${match.available ? "da" : "na"} Living Dex`}
                  disabled={selection.disabled}
                  onClick={() => selection.onToggleAvailable(match)}
                  className="min-h-11 gap-1.5 px-2 text-xs"
                >
                  {match.available ? (
                    <Check className="text-caught" aria-hidden="true" />
                  ) : (
                    <Plus aria-hidden="true" />
                  )}
                  {match.available ? "Na Living Dex" : "Marcar na Living Dex"}
                </Button>
              </li>
            );
          }
          return (
            <li key={form?.id ?? id}>
              {tracking ? (
                <button
                  type="button"
                  aria-label={`${name} ${tracking.statusLabel ?? "obtido"}`}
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
