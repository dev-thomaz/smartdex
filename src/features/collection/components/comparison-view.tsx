"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import {
  COLLECTION_IDS,
  COLLECTION_TRACKERS,
  getCollectionHref,
  getCollectionLabel,
  getGameVersionGroup,
  getHomeTransferMode,
  isCollectionId,
  isGameId,
  isTrackerId,
  type CollectionId,
} from "@/features/games/config";
import { DexTabs } from "@/features/pokedex/components/pokedex-toolbar";
import { ALL_DEX } from "@/features/pokedex/filters";
import { useCollectionStore } from "@/stores/collection-store";
import { usePreferencesStore } from "@/stores/preferences-store";
import type { CollectionSpecies } from "@/types/domain";

import { compareCollections, compareHomeForms, type ComparisonCatalog } from "../comparison";
import { CollectionSpeciesList } from "./collection-species-list";

const empty = new Set<number>();
const options = COLLECTION_IDS.map((id) => ({ id, name: getCollectionLabel(id).name })).sort(
  (a, b) => a.name.localeCompare(b.name, "en"),
);
const selectClass =
  "min-h-12 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-60";

const transferNotes = {
  connected:
    "Para transferir um Pokémon específico, confira os jogos permitidos na ficha dele no HOME.",
  "return-only":
    "Pelo HOME, só podem voltar a Let’s Go os Pokémon vindos de Let’s Go que ainda não passaram por outro jogo.",
  unavailable:
    "Este destino não recebe Pokémon do HOME. A comparação indica quais espécies e formas constam na Pokédex.",
};

export function ComparisonView({
  species,
  catalogs,
}: {
  species: CollectionSpecies[];
  catalogs: Record<CollectionId, ComparisonCatalog>;
}) {
  const requested = useSearchParams().get("destino");
  const lastGame = usePreferencesStore((s) => s.lastGame);
  const [selectedDestination, setDestination] = useState<CollectionId | "" | null>(null);
  const [selectedDex, setDex] = useState("");
  const [selectedSource, setSource] = useState<CollectionId | "">("");
  const caught = useCollectionStore((s) => s.caught);
  const ownedForms = useCollectionStore((s) => s.forms);
  const ready = useCollectionStore((s) => s.status === "ready" || s.status === "error");
  const preferredDestination =
    selectedDestination ?? (isCollectionId(requested) ? requested : (lastGame ?? ""));

  const dexSets = useMemo(
    () => new Map(COLLECTION_IDS.map((id) => [id, new Set(catalogs[id].speciesIds)])),
    [catalogs],
  );
  const withProgress = options.filter(({ id }) => {
    const allowed = dexSets.get(id);
    return [...(caught[id] ?? empty)].some((speciesId) => allowed?.has(speciesId));
  });
  const destination = withProgress.some(({ id }) => id === preferredDestination)
    ? preferredDestination
    : "";
  const destinationCatalog = destination ? catalogs[destination] : null;
  const destinationDexes = destinationCatalog?.dexes ?? [];
  const destinationDex =
    destinationDexes.find((dex) => dex.id === selectedDex) ?? destinationDexes[0];

  const sources = withProgress.filter(({ id }) => id !== destination);
  const source = sources.some(({ id }) => id === selectedSource) ? selectedSource : "";
  const differences =
    destination && source && destinationDex
      ? compareCollections(
          species,
          new Set(destinationDex.speciesIds),
          caught[destination] ?? empty,
          dexSets.get(source) ?? empty,
          caught[source] ?? empty,
        )
      : [];
  const regional = isTrackerId(source) && COLLECTION_TRACKERS[source].trackForms ? source : null;
  const formResults =
    regional && destinationCatalog
      ? compareHomeForms(
          differences,
          ownedForms[regional] ?? {},
          new Set(destinationCatalog.formIds),
        )
      : null;
  const results = formResults?.matches ?? differences;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold sm:text-3xl">Comparar coleções</h1>
        <p className="text-muted-foreground">
          Veja quais Pokémon obtidos na origem são compatíveis com o destino e ainda faltam nele.
        </p>
        <p id="comparison-progress-note" className="text-sm text-muted-foreground">
          Apenas jogos e coleções com pelo menos um Pokémon obtido aparecem nos seletores.
        </p>
      </header>
      <div className="grid gap-4 rounded-2xl border bg-card p-4 sm:grid-cols-2 sm:p-5">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
          Destino · onde faltam
          <select
            className={selectClass}
            value={destination}
            aria-describedby="comparison-progress-note"
            disabled={!ready || withProgress.length === 0}
            onChange={(event) => {
              const id = event.target.value;
              setDestination(isCollectionId(id) ? id : "");
              setDex("");
              if (id === selectedSource) setSource("");
            }}
          >
            <option value="">Selecione um jogo ou coleção</option>
            {withProgress.map(({ id, name }) => (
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
            aria-describedby="comparison-progress-note"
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
        {isGameId(destination) && destinationDex && destinationDexes.length > 1 && (
          <div className="min-w-0 sm:col-span-2">
            <DexTabs
              label="Pokédex do destino"
              dexes={getGameVersionGroup(destination).pokedexes}
              sizes={Object.fromEntries(
                destinationDexes.map(({ id, speciesIds }) => [id, speciesIds.length]),
              )}
              showAll={destinationDexes.some(({ id }) => id === ALL_DEX)}
              value={destinationDex.id}
              onChange={setDex}
            />
          </div>
        )}
      </div>
      {!ready ? (
        <p role="status" className="text-muted-foreground">
          Carregando seu progresso…
        </p>
      ) : withProgress.length < 2 ? (
        <p role="status" className="text-muted-foreground">
          Marque pelo menos um Pokémon como obtido em dois jogos ou coleções para comparar.
        </p>
      ) : (
        destination &&
        source && (
          <>
            {regional && (
              <p className="rounded-xl border bg-card p-3 text-sm text-muted-foreground">
                {transferNotes[getHomeTransferMode(destination)]}
              </p>
            )}
            <p role="status" className="text-muted-foreground">
              {results.length === 0
                ? formResults?.unspecified.length || formResults?.unconfirmed.length
                  ? "Nenhuma forma confirmada para o destino."
                  : "Nenhum Pokémon da origem está faltando no destino."
                : `${results.length} ${results.length === 1 ? "Pokémon encontrado" : "Pokémon encontrados"}`}
            </p>
            {results.length > 0 && (
              <CollectionSpeciesList
                key={`${destination}:${destinationDex?.id}:${source}`}
                species={results}
              />
            )}
            {regional && formResults && formResults.unspecified.length > 0 && (
              <section aria-labelledby="unspecified-forms" className="flex flex-col gap-2">
                <h2 id="unspecified-forms" className="text-lg font-semibold">
                  Forma a informar no HOME
                </h2>
                <p className="text-sm text-muted-foreground">
                  Estas marcações foram feitas por espécie. Escolha a forma na sua{" "}
                  <Link
                    href={getCollectionHref(regional)}
                    className="font-semibold text-primary underline"
                  >
                    coleção do HOME
                  </Link>
                  .
                </p>
                <CollectionSpeciesList
                  key={`${destination}:unspecified`}
                  species={formResults.unspecified}
                />
              </section>
            )}
            {formResults && formResults.unconfirmed.length > 0 && (
              <section aria-labelledby="unconfirmed-forms" className="flex flex-col gap-2">
                <h2 id="unconfirmed-forms" className="text-lg font-semibold">
                  Formas sem registro no destino
                </h2>
                <CollectionSpeciesList
                  key={`${destination}:unconfirmed`}
                  species={formResults.unconfirmed}
                />
              </section>
            )}
          </>
        )
      )}
    </div>
  );
}
