"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { POKEMON_HOME_ID } from "@/features/games/config";
import { useCollectionStore } from "@/stores/collection-store";

export function HomeProgressReset({ onCleared }: { onCleared: () => void }) {
  const clearCollection = useCollectionStore((state) => state.clearCollection);
  const hasProgress = useCollectionStore((state) =>
    Boolean(
      state.caught[POKEMON_HOME_ID]?.size ||
      state.owned[POKEMON_HOME_ID]?.size ||
      Object.keys(state.knownForms[POKEMON_HOME_ID] ?? {}).length,
    ),
  );
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function clearProgress() {
    setBusy(true);
    setFailed(false);
    try {
      await clearCollection(POKEMON_HOME_ID);
      setOpen(false);
      onCleared();
      toast.success("Progresso do Pokémon HOME limpo.");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setFailed(false);
        setOpen(next);
      }}
    >
      <SheetTrigger asChild>
        <Button variant="outline" className="min-h-11 gap-2" disabled={!hasProgress}>
          <Trash2 aria-hidden="true" /> Limpar progresso
        </Button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="mx-auto max-w-lg rounded-t-2xl border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <SheetTitle className="text-lg">Limpar progresso do Pokémon HOME?</SheetTitle>
        <SheetDescription>
          Isso apaga todas as marcações e formas da coleção Pokémon HOME do SmartDex neste
          navegador.
        </SheetDescription>
        {failed && (
          <p role="alert" className="text-destructive">
            Não foi possível limpar a coleção. Tente novamente.
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            className="min-h-11"
            disabled={busy}
            onClick={() => {
              setFailed(false);
              setOpen(false);
            }}
          >
            Cancelar
          </Button>
          <Button
            variant="destructive"
            className="min-h-11"
            disabled={busy}
            onClick={() => void clearProgress()}
          >
            {busy ? "Limpando…" : "Limpar Pokémon HOME"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
