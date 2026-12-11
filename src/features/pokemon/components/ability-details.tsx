"use client";

import { Info } from "lucide-react";
import { useId } from "react";
import { Popover } from "radix-ui";

import { Button } from "@/components/ui/button";
import type { AbilityInfo } from "@/types/domain";

export function AbilityDetails({ ability }: { ability: AbilityInfo }) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button
          variant="outline"
          className="h-auto min-h-11 flex-wrap gap-2 rounded-xl px-3 py-2 text-left font-semibold whitespace-normal"
        >
          <span lang="en">{ability.name}</span>
          {ability.hidden && (
            <span className="rounded-md bg-secondary px-1.5 py-0.5 text-xs text-secondary-foreground">
              Oculta
            </span>
          )}
          <Info className="text-muted-foreground" aria-hidden="true" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          className="z-50 max-h-(--radix-popover-content-available-height) w-[min(20rem,var(--radix-popover-content-available-width))] overflow-auto rounded-xl border bg-popover p-4 text-sm text-popover-foreground shadow-lg"
        >
          <p id={titleId} className="mb-1 font-bold" lang="en">
            {ability.name}
          </p>
          <div id={descriptionId} className="leading-relaxed">
            {ability.description ? (
              <p lang="en">{ability.description}</p>
            ) : (
              <p className="text-muted-foreground">
                A PokéAPI não traz uma descrição para este jogo.
              </p>
            )}
            {ability.hidden && (
              <div className="mt-3 border-t pt-3">
                <p className="font-semibold">O que significa «oculta»?</p>
                <p className="mt-1 text-muted-foreground">
                  É uma alternativa às habilidades comuns da espécie. O jeito de conseguir um
                  Pokémon com essa habilidade varia conforme o jogo e a espécie. Em alguns jogos,
                  ela pode vir de encontros especiais ou ser desbloqueada com um{" "}
                  <span lang="en">Ability Patch</span>.
                </p>
              </div>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
