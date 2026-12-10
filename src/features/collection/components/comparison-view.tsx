"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import {
  COLLECTION_IDS,
  getCollectionLabel,
  isCollectionId,
  type CollectionId,
} from "@/features/games/config";
import { useCollectionStore } from "@/stores/collection-store";
import { usePreferencesStore } from "@/stores/preferences-store";
import type { CollectionSpecies } from "@/types/domain";

import { compareCollections } from "../comparison";
import { CollectionSpeciesList } from "./collection-species-list";

const empty = new Set<number>();
const options = COLLECTION_IDS.map((id) => ({ id, name: getCollectionLabel(id).name })).sort(
  (a, b) => a.name.localeCompare(b.name, "en"),
);
const selectClass =
  "min-h-12 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-60";

export function ComparisonView({
  species,
  dexes,
}: {
  species: CollectionSpecies[];
  dexes: Record<CollectionId, number[]>;
}) {
  const requested = useSearchParams().get("destino");
  const lastGame = usePreferencesStore((s) => s.lastGame);
  const [selectedDestination, setDestination] = useState<CollectionId | "" | null>(null);
  const [selectedSource, setSource] = useState<CollectionId | "">("");
  const caught = useCollectionStore((s) => s.caught);
  const ready = useCollectionStore((s) => s.status === "ready" || s.status === "error");
  const destination =
    selectedDestination ?? (isCollectionId(requested) ? requested : (lastGame ?? ""));

  const dexSets = useMemo(
    () => new Map(COLLECTION_IDS.map((id) => [id, new Set(dexes[id])])),
    [dexes],
  );
  const sources = options.filter(({ id }) => {
    if (id === destination) return false;
    const allowed = dexSets.get(id);
    return [...(caught[id] ?? empty)].some((speciesId) => allowed?.has(speciesId));
  });
  const source = sources.some(({ id }) => id === selectedSource) ? selectedSource : "";
  const results =
    destination && source
      ? compareCollections(
          species,
          dexSets.get(destination) ?? empty,
          caught[destination] ?? empty,
          dexSets.get(source) ?? empty,
          caught[source] ?? empty,
        )
      : [];

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold sm:text-3xl">Comparar coleções</h1>
        <p className="text-muted-foreground">
          Veja quais Pokémon obtidos na origem são compatíveis com o destino e ainda faltam nele.
        </p>
      </header>
      <div className="grid gap-4 rounded-2xl border bg-card p-4 sm:grid-cols-2 sm:p-5">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
          Destino · onde faltam
          <select
            className={selectClass}
            value={destination}
            onChange={(event) => {
              const id = event.target.value;
              setDestination(isCollectionId(id) ? id : "");
              if (id === selectedSource) setSource("");
            }}
          >
            <option value="">Selecione um jogo ou coleção</option>
            {options.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
          Origem · onde você já tem
          <select
            className={selectClass}
            value={source}
            disabled={!ready || !destination || sources.length === 0}
            onChange={(event) => {
              const id = event.target.value;
              setSource(isCollectionId(id) ? id : "");
            }}
          >
            <option value="">Selecione uma coleção com progresso</option>
            {sources.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!ready ? (
        <p role="status" className="text-muted-foreground">
          Carregando seu progresso…
        </p>
      ) : destination && sources.length === 0 ? (
        <p role="status" className="text-muted-foreground">
          Marque um Pokémon como obtido em outra coleção para comparar.
        </p>
      ) : (
        destination &&
        source && (
          <>
            <p role="status" className="text-muted-foreground">
              {results.length === 0
                ? "Nenhum Pokémon da origem está faltando no destino."
                : `${results.length} ${results.length === 1 ? "Pokémon encontrado" : "Pokémon encontrados"}`}
            </p>
            {results.length > 0 && (
              <CollectionSpeciesList key={`${destination}:${source}`} species={results} />
            )}
          </>
        )
      )}
    </div>
  );
}
