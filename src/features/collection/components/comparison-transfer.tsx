"use client";

import { ArrowRight, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PokemonArtwork } from "@/components/pokemon/pokemon-artwork";
import { Button } from "@/components/ui/button";
import { getCollectionLabel, type CollectionId } from "@/features/games/config";
import { useCollectionStore } from "@/stores/collection-store";

import type { ComparisonMatch } from "../comparison";
import { collectionEntryKey, CollectionSpeciesList } from "./collection-species-list";

export function ComparisonTransfer({
  source,
  destination,
  candidates,
}: {
  source: CollectionId;
  destination: CollectionId;
  candidates: readonly ComparisonMatch[];
}) {
  const [selection, setSelection] = useState<ReadonlySet<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const transfer = useCollectionStore((state) => state.transferOwned);
  const setOwned = useCollectionStore((state) => state.setOwned);
  const selectable = candidates.filter((entry) => entry.available && entry.compatible);
  const selected = selectable.filter((entry) => selection.has(collectionEntryKey(entry)));
  const selectedIds = new Set(selected.map(collectionEntryKey));
  const matches = new Map(candidates.map((entry) => [collectionEntryKey(entry), entry]));

  function toggle(id: number) {
    setSelection((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAvailable(entry: ComparisonMatch) {
    const id = collectionEntryKey(entry);
    setSelection((current) => {
      if (!current.has(id)) return current;
      const next = new Set(current);
      next.delete(id);
      return next;
    });
    void setOwned(source, { speciesId: entry.id, formId: entry.form?.id }, !entry.available);
  }

  async function confirmTransfer() {
    setBusy(true);
    try {
      await transfer(
        source,
        destination,
        selected.map((entry) => ({
          speciesId: entry.id,
          formId: entry.form?.id,
        })),
      );
      setSelection(new Set());
      toast.success(
        `${selected.length} Pokémon ${selected.length === 1 ? "transferido" : "transferidos"} no SmartDex.`,
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível registrar a transferência.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Selecione os Pokémon que deseja transferir.</p>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={busy || selected.length === selectable.length}
          onClick={() => setSelection(new Set(selectable.map(collectionEntryKey)))}
        >
          Selecionar todos
        </Button>
      </div>
      <CollectionSpeciesList
        species={candidates}
        selection={{
          ids: selectedIds,
          matches,
          onToggle: toggle,
          onToggleAvailable: toggleAvailable,
          disabled: busy,
        }}
      />
      {selected.length > 0 && (
        <section
          aria-labelledby="transfer-selection"
          className="flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:p-5"
        >
          <h2 id="transfer-selection" className="text-lg font-semibold">
            Selecionados ({selected.length})
          </h2>
          <p className="text-sm text-muted-foreground">
            {getCollectionLabel(source).name} → {getCollectionLabel(destination).name}
          </p>
          <ul className="flex flex-wrap gap-2" aria-label="Pokémon selecionados">
            {selected.map((entry) => {
              const key = collectionEntryKey(entry);
              const name = entry.form ? `${entry.name} (${entry.form.label})` : entry.name;
              return (
                <li
                  key={key}
                  className="group relative grid size-16 place-items-center rounded-xl border bg-background"
                  title={name}
                >
                  <PokemonArtwork
                    pokemonId={entry.form?.id ?? entry.artId}
                    name={name}
                    size={48}
                    sprite
                    className="size-12 [image-rendering:pixelated]"
                  />
                  <button
                    type="button"
                    aria-label={`Remover ${name} da seleção`}
                    disabled={busy}
                    onClick={() => toggle(key)}
                    className="absolute -top-1 -right-1 flex size-11 items-start justify-end rounded-xl p-0.5 outline-none focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                  >
                    <span className="grid size-6 place-items-center rounded-full border bg-card text-foreground shadow-sm">
                      <X className="size-4" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-muted-foreground">
            Registre no SmartDex uma transferência que você fez entre os jogos.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              className="min-h-11"
              disabled={busy}
              onClick={() => setSelection(new Set())}
            >
              Cancelar
            </Button>
            <Button className="min-h-11" disabled={busy} onClick={() => void confirmTransfer()}>
              <ArrowRight aria-hidden="true" /> {busy ? "Transferindo…" : "Transferir"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
