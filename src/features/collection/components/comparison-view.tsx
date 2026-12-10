"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import {
  COLLECTION_IDS,
  COLLECTION_TRACKERS,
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

import { compareCollections, compareOwnedForms, type ComparisonCatalog } from "../comparison";
import { CollectionModeChips, type CollectionMode } from "./collection-mode-chips";
import { ComparisonGameSelect } from "./comparison-game-select";
import { ComparisonInventory } from "./comparison-inventory";
import { ComparisonTransfer } from "./comparison-transfer";
import { CollectionSpeciesList, type CollectionListEntry } from "./collection-species-list";

const empty = new Set<number>();
const options = COLLECTION_IDS.map((id) => {
  const { name, accent } = getCollectionLabel(id);
  return { id, name, accent };
}).sort((a, b) => a.name.localeCompare(b.name, "en"));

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
  const [selectedGoal, setGoal] = useState<CollectionMode | null>(null);
  const [selectedSource, setSource] = useState<CollectionId | "">("");
  const caught = useCollectionStore((s) => s.caught);
  const owned = useCollectionStore((s) => s.owned);
  const ownedForms = useCollectionStore((s) => s.forms);
  const ready = useCollectionStore((s) => s.status === "ready" || s.status === "error");
  const preferredDestination =
    selectedDestination ?? (isCollectionId(requested) ? requested : (lastGame ?? ""));

  const dexSets = useMemo(
    () => new Map(COLLECTION_IDS.map((id) => [id, new Set(catalogs[id].speciesIds)])),
    [catalogs],
  );
  const withProgress = options
    .filter(({ id }) => {
      const allowed = dexSets.get(id);
      return [...(caught[id] ?? empty), ...(owned[id] ?? empty)].some((speciesId) =>
        allowed?.has(speciesId),
      );
    })
    .map((option) => ({ ...option, coverPokemonId: catalogs[option.id].coverPokemonId }));
  const destination = withProgress.some(({ id }) => id === preferredDestination)
    ? preferredDestination
    : "";
  const destinationCatalog = destination ? catalogs[destination] : null;
  const destinationDexes = destinationCatalog?.dexes ?? [];
  const destinationDex =
    destinationDexes.find((dex) => dex.id === selectedDex) ?? destinationDexes[0];

  const sources = withProgress.filter(({ id }) => id !== destination);
  const source = sources.some(({ id }) => id === selectedSource) ? selectedSource : "";
  const homeDestination = isTrackerId(destination) && COLLECTION_TRACKERS[destination].trackForms;
  const goal = selectedGoal ?? (homeDestination ? "living" : "pokedex");
  const sourceCatalog = source ? catalogs[source] : null;
  const sourceDex = source ? (dexSets.get(source) ?? empty) : empty;
  const available = source ? (owned[source] ?? empty) : empty;
  const destinationOwned = destination ? (owned[destination] ?? empty) : empty;
  const destinationForms = destination ? ownedForms[destination] : undefined;
  const differences =
    destination && source && destinationDex
      ? compareCollections(
          species,
          new Set(destinationDex.speciesIds),
          goal === "pokedex" ? (caught[destination] ?? empty) : empty,
          sourceDex,
          available,
        )
      : [];
  const fromHome = isTrackerId(source) && COLLECTION_TRACKERS[source].trackForms;
  const formResults = compareOwnedForms(
    differences.filter(
      (entry) => !destinationOwned.has(entry.id) || destinationForms?.[entry.id]?.length,
    ),
    source ? (ownedForms[source] ?? {}) : {},
    new Set(sourceCatalog?.formIds),
    new Set(destinationCatalog?.formIds),
  );
  const missing = (entry: CollectionListEntry) =>
    !destinationOwned.has(entry.id) ||
    (entry.form && !destinationForms?.[entry.id]?.includes(entry.form.id));
  const results = formResults.matches.filter(missing);
  const unconfirmed = formResults.unconfirmed.filter(missing);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold sm:text-3xl">Comparar coleções</h1>
        <p className="text-muted-foreground">
          Compare os Pokémon marcados como Tenho agora na origem com o que falta no destino.
        </p>
        <p id="comparison-progress-note" className="text-sm text-muted-foreground">
          Apenas jogos e coleções com pelo menos um Pokémon obtido aparecem nos seletores.
        </p>
      </header>
      <div className="grid gap-4 rounded-2xl border bg-card p-4 sm:grid-cols-2 sm:p-5">
        <ComparisonGameSelect
          label="Destino · onde faltam"
          value={destination}
          options={withProgress}
          placeholder="Selecione um jogo ou coleção"
          disabled={!ready || withProgress.length === 0}
          onChange={(id) => {
            setDestination(id);
            setDex("");
            setGoal(null);
            if (id === selectedSource) setSource("");
          }}
        />
        <ComparisonGameSelect
          label="Origem · onde você já tem"
          value={source}
          options={sources}
          placeholder="Selecione uma coleção com progresso"
          disabled={!ready || !destination || sources.length === 0}
          onChange={setSource}
        />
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
        {destination && (
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-sm font-semibold">Completar</p>
            <CollectionModeChips label="Objetivo do comparativo" value={goal} onChange={setGoal} />
          </div>
        )}
      </div>
      {destination && destinationCatalog && (
        <ComparisonInventory
          key={destination}
          game={destination}
          side="Destino"
          species={species}
          dex={dexSets.get(destination) ?? empty}
          validForms={destinationCatalog.formIds}
        />
      )}
      {source && sourceCatalog && (
        <ComparisonInventory
          key={source}
          game={source}
          side="Origem"
          species={species}
          dex={sourceDex}
          validForms={sourceCatalog.formIds}
        />
      )}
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
            {fromHome && (
              <p className="rounded-xl border bg-card p-3 text-sm text-muted-foreground">
                {transferNotes[getHomeTransferMode(destination)]}
              </p>
            )}
            <p role="status" className="text-muted-foreground">
              {results.length === 0
                ? available.size === 0
                  ? "Marque na origem os Pokémon que você tem agora."
                  : formResults.unspecified.length || unconfirmed.length
                    ? "Nenhuma forma confirmada para o destino."
                    : "Nenhum Pokémon da origem está faltando no destino."
                : `${results.length} ${results.length === 1 ? "Pokémon encontrado" : "Pokémon encontrados"}`}
            </p>
            {results.length > 0 && (
              <ComparisonTransfer
                key={`${destination}:${destinationDex?.id}:${source}:${goal}`}
                source={source}
                destination={destination}
                candidates={results}
              />
            )}
            {formResults.unspecified.length > 0 && (
              <section aria-labelledby="unspecified-forms" className="flex flex-col gap-2">
                <h2 id="unspecified-forms" className="text-lg font-semibold">
                  Forma a informar na origem
                </h2>
                <p className="text-sm text-muted-foreground">
                  Abra Editar Tenho agora na origem e marque a forma que você tem.
                </p>
                <CollectionSpeciesList
                  key={`${destination}:unspecified`}
                  species={formResults.unspecified}
                />
              </section>
            )}
            {unconfirmed.length > 0 && (
              <section aria-labelledby="unconfirmed-forms" className="flex flex-col gap-2">
                <h2 id="unconfirmed-forms" className="text-lg font-semibold">
                  Formas sem registro no destino
                </h2>
                <CollectionSpeciesList key={`${destination}:unconfirmed`} species={unconfirmed} />
              </section>
            )}
          </>
        )
      )}
    </div>
  );
}
