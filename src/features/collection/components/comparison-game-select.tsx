"use client";

import { Check, ChevronDown, ChevronUp, Gamepad2, X } from "lucide-react";
import { Select } from "radix-ui";
import { useId } from "react";

import { PokemonArtwork } from "@/components/pokemon/pokemon-artwork";
import { isCollectionId, type CollectionId } from "@/features/games/config";

export interface ComparisonGameOption {
  id: CollectionId;
  name: string;
  accent: string;
  coverPokemonId: number | null;
}

const itemClass =
  "relative flex min-h-12 cursor-default items-center gap-3 rounded-xl py-1.5 pr-9 pl-2 text-sm outline-none select-none data-[highlighted]:bg-accent data-[state=checked]:font-semibold";

function CollectionThumbnail({ option }: { option?: ComparisonGameOption }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted shadow-inner"
      style={option ? { backgroundColor: option.accent } : undefined}
    >
      {option?.coverPokemonId ? (
        <PokemonArtwork
          key={option.coverPokemonId}
          pokemonId={option.coverPokemonId}
          name=""
          size={32}
          className="size-8 drop-shadow-md"
        />
      ) : (
        <Gamepad2 className={option ? "size-5 text-white" : "size-5 text-muted-foreground"} />
      )}
    </span>
  );
}

export function ComparisonGameSelect({
  label,
  value,
  options,
  placeholder,
  disabled,
  onChange,
}: {
  label: string;
  value: CollectionId | "";
  options: ComparisonGameOption[];
  placeholder: string;
  disabled: boolean;
  onChange: (value: CollectionId | "") => void;
}) {
  const id = useId();
  const selected = options.find((option) => option.id === value);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label id={`${id}-label`} htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <Select.Root
        value={value}
        disabled={disabled}
        onValueChange={(next) => onChange(isCollectionId(next) ? next : "")}
      >
        <Select.Trigger
          id={id}
          aria-labelledby={`${id}-label ${id}-value`}
          aria-describedby="comparison-progress-note"
          className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-input bg-background p-2 pr-3 text-left text-sm font-semibold transition-colors outline-none hover:bg-accent/60 focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-60 data-[placeholder]:text-muted-foreground data-[state=open]:border-ring [&[data-state=open]>svg]:rotate-180"
        >
          <CollectionThumbnail option={selected} />
          <span id={`${id}-value`} className="min-w-0 flex-1 text-pretty">
            <Select.Value placeholder={placeholder}>{selected?.name}</Select.Value>
          </span>
          <Select.Icon asChild>
            <ChevronDown
              className="size-4 shrink-0 text-muted-foreground transition-transform"
              aria-hidden="true"
            />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            aria-labelledby={`${id}-label`}
            position="popper"
            sideOffset={6}
            collisionPadding={12}
            className="z-50 max-h-[min(22rem,var(--radix-select-content-available-height))] w-(--radix-select-trigger-width) overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-lg motion-safe:animate-in motion-safe:fade-in-0"
          >
            <Select.ScrollUpButton className="grid h-6 place-items-center text-muted-foreground">
              <ChevronUp className="size-4" aria-hidden="true" />
            </Select.ScrollUpButton>
            <Select.Viewport className="p-1.5">
              {options.map((option) => (
                <Select.Item key={option.id} value={option.id} className={itemClass}>
                  <CollectionThumbnail option={option} />
                  <Select.ItemText>{option.name}</Select.ItemText>
                  <Select.ItemIndicator className="absolute right-3 grid place-items-center text-primary">
                    <Check className="size-4" aria-hidden="true" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
              {selected && (
                <>
                  <Select.Separator className="my-1 h-px bg-border" />
                  <Select.Item value="clear-selection" className={itemClass}>
                    <X className="ml-3 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <Select.ItemText>Limpar seleção</Select.ItemText>
                  </Select.Item>
                </>
              )}
            </Select.Viewport>
            <Select.ScrollDownButton className="grid h-6 place-items-center text-muted-foreground">
              <ChevronDown className="size-4" aria-hidden="true" />
            </Select.ScrollDownButton>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}
