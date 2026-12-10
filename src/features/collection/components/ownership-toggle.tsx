"use client";

import { Check, Package } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { GameId } from "@/features/games/config";
import { cn } from "@/lib/utils";
import { useCollectionStore, useIsOwned } from "@/stores/collection-store";

export function OwnershipToggle({
  game,
  speciesId,
  name,
  formId,
  className,
}: {
  game: GameId;
  speciesId: number;
  name: string;
  formId?: number;
  className?: string;
}) {
  const owned = useIsOwned(game, speciesId, formId);
  const toggle = useCollectionStore((state) => state.toggleOwned);
  return (
    <Button
      type="button"
      variant="outline"
      aria-label={`Tenho ${name} agora`}
      aria-pressed={owned}
      onClick={() => void toggle(game, speciesId, formId)}
      className={cn("min-h-11 gap-1.5 rounded-xl", owned && "border-caught bg-accent", className)}
    >
      {owned ? <Check aria-hidden="true" /> : <Package aria-hidden="true" />}
      Tenho agora
    </Button>
  );
}
