"use client";

import { ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";

import { Button } from "@/components/ui/button";
import { COLLECTION_TRACKERS, type TrackerId } from "@/features/games/config";
import { SearchField, StatusChips } from "@/features/pokedex/components/pokedex-toolbar";
import {
  ALL_DEX,
  matchesQuery,
  matchesStatus,
  type StatusFilter,
} from "@/features/pokedex/filters";
import { useCaughtSet, useCollectionStore } from "@/stores/collection-store";
import type { CollectionSpecies } from "@/types/domain";

import { computeProgressForSpecies } from "../progress";
import { CollectionSpeciesList } from "./collection-species-list";
import { ProgressMeter } from "./progress-meter";

const EMPTY_FORMS = {};

export function TrackerView({
  id,
  species,
  asOf,
}: {
  id: TrackerId;
  species: CollectionSpecies[];
  asOf?: string;
}) {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const caught = useCaughtSet(id);
  const toggle = useCollectionStore((s) => s.toggle);
  const owned = useCollectionStore((s) => s.forms[id] ?? EMPTY_FORMS);
  const toggleForm = useCollectionStore((s) => s.toggleForm);
  const tracker = COLLECTION_TRACKERS[id];
  const ready = useCollectionStore((s) => s.status === "ready" || s.status === "error");
  const progress = ready
    ? computeProgressForSpecies(
        species.map((entry) => entry.id),
        caught,
      )
    : null;
  const filtered = species.filter(
    (entry) =>
      matchesStatus(entry, status, caught) &&
      (matchesQuery(entry, ALL_DEX, deferredQuery) ||
        (tracker.trackForms &&
          entry.forms?.some((form) =>
            matchesQuery(
              { id: entry.id, name: `${entry.name} ${form.label}`, slug: form.slug },
              ALL_DEX,
              deferredQuery,
            ),
          ))),
  );

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold sm:text-3xl">{tracker.name}</h1>
          <p className="text-muted-foreground">
            {tracker.trackForms
              ? "Marque as espécies e as formas regionais que você tem no HOME."
              : "Marque as espécies que você tem."}{" "}
            Sua coleção fica salva neste navegador.
          </p>
        </div>
        <Button asChild variant="outline" className="min-h-11 gap-2">
          <Link href={{ pathname: "/comparar", query: { destino: id } }}>
            <ArrowLeftRight aria-hidden="true" /> Comparar
          </Link>
        </Button>
      </header>
      <section
        aria-label="Progresso da coleção"
        className="flex flex-col gap-2 rounded-2xl border bg-card p-4"
      >
        <ProgressMeter
          label={asOf ? "Espécies lançadas" : "Pokédex Nacional"}
          progress={progress}
        />
        {asOf && (
          <p className="text-xs text-muted-foreground">
            Lista de lançamentos do PvPoke atualizada em {asOf.split("-").reverse().join("/")}.
          </p>
        )}
      </section>
      <div className="flex flex-col gap-3">
        <SearchField game={id} value={query} onChange={setQuery} />
        <StatusChips value={status} onChange={setStatus} caughtLabel="Obtidos" />
      </div>
      <p className="text-sm text-muted-foreground" role="status">
        {filtered.length ? `${filtered.length} Pokémon` : "Nenhum Pokémon encontrado."}
      </p>
      {filtered.length > 0 && (
        <CollectionSpeciesList
          key={`${status}:${deferredQuery}`}
          species={filtered}
          tracking={{
            caught,
            onToggle: (speciesId) => void toggle(id, speciesId),
            regional: tracker.trackForms
              ? { owned, onToggle: (speciesId, formId) => void toggleForm(id, speciesId, formId) }
              : undefined,
          }}
        />
      )}
    </div>
  );
}
