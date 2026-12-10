"use client";

import { ArrowRight, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PokemonArtwork } from "@/components/pokemon/pokemon-artwork";
import { Button } from "@/components/ui/button";
import {
  canTransferViaHome,
  getCollectionLabel,
  POKEMON_HOME_ID,
  type CollectionId,
} from "@/features/games/config";
import { TransferConflict, useCollectionStore } from "@/stores/collection-store";

import type { ComparisonMatch } from "../comparison";
import { hasTransferDuplicate } from "../forms";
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
  const [viaHome, setViaHome] = useState(false);
  const transfer = useCollectionStore((state) => state.transferOwned);
  const setOwned = useCollectionStore((state) => state.setOwned);
  const owned = useCollectionStore((state) => state.owned);
  const forms = useCollectionStore((state) => state.forms);
  const canUseHome = canTransferViaHome(source, destination);
  const transferDestination = viaHome ? POKEMON_HOME_ID : destination;
  const duplicates = findDuplicates(transferDestination);
  const selectable = candidates.filter(
    (entry) => entry.available && entry.compatible && !duplicates.has(collectionEntryKey(entry)),
  );
  const selected = selectable.filter((entry) => selection.has(collectionEntryKey(entry)));
  const selectedIds = new Set(selected.map(collectionEntryKey));
  const matches = new Map(candidates.map((entry) => [collectionEntryKey(entry), entry]));

  function findDuplicates(target: CollectionId) {
    const targetOwned = owned[target];
    const targetForms = forms[target];
    return new Set(
      candidates
        .filter(({ id, form }) =>
          hasTransferDuplicate(targetOwned?.has(id) ?? false, targetForms?.[id], form?.id),
        )
        .map(collectionEntryKey),
    );
  }

  function changeTransferRoute(throughHome: boolean) {
    const nextDuplicates = findDuplicates(throughHome ? POKEMON_HOME_ID : destination);
    setViaHome(throughHome);
    setSelection((current) => new Set([...current].filter((id) => !nextDuplicates.has(id))));
  }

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
        transferDestination,
        selected.map((entry) => ({
          speciesId: entry.id,
          formId: entry.form?.id,
        })),
      );
      setSelection(new Set());
      const count = `${selected.length} Pokémon ${selected.length === 1 ? "transferido" : "transferidos"}`;
      toast.success(
        viaHome ? `${count} para o Pokémon HOME no SmartDex.` : `${count} no SmartDex.`,
      );
    } catch (error) {
      if (error instanceof TransferConflict) {
        const entry = matches.get(error.pokemon.formId ?? error.pokemon.speciesId);
        if (entry) {
          const name = entry.form ? `${entry.name} (${entry.form.label})` : entry.name;
          toast.error(
            error.reason === "destination-duplicate"
              ? `${name} já consta na coleção de ${getCollectionLabel(transferDestination).name}. Revise a seleção.`
              : `${name} ficou indisponível na origem. Revise a seleção.`,
          );
          return;
        }
      }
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
      {canUseHome && (
        <div className="rounded-xl border bg-card px-3">
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              checked={viaHome}
              disabled={busy}
              onChange={(event) => changeTransferRoute(event.target.checked)}
              aria-describedby={viaHome ? "transfer-via-home-note" : undefined}
              className="size-4 shrink-0 accent-primary focus-visible:ring-3 focus-visible:ring-ring"
            />
            Intermediar pelo Pokémon HOME
          </label>
          {viaHome && (
            <p id="transfer-via-home-note" className="pb-3 pl-7 text-sm text-muted-foreground">
              O lote vai para o HOME. Depois, selecione Pokémon HOME como origem para concluir a
              transferência.
            </p>
          )}
        </div>
      )}
      <CollectionSpeciesList
        species={candidates}
        selection={{
          ids: selectedIds,
          matches,
          duplicates: {
            ids: duplicates,
            label:
              transferDestination === POKEMON_HOME_ID
                ? "Já está no Pokémon HOME"
                : "Já está na Living Dex do destino",
          },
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
            {getCollectionLabel(source).name} → {getCollectionLabel(transferDestination).name}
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
              <ArrowRight aria-hidden="true" />{" "}
              {busy ? "Transferindo…" : viaHome ? "Transferir para o HOME" : "Transferir"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
