import { cn } from "@/lib/utils";

export type CollectionMode = "pokedex" | "living";

const modes = [
  { id: "pokedex", label: "Pokédex" },
  { id: "living", label: "Living Dex" },
] as const;

export function CollectionModeChips({
  value,
  onChange,
  label,
}: {
  value: CollectionMode;
  onChange: (mode: CollectionMode) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {modes.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            "inline-flex h-11 items-center rounded-full border px-4 text-sm font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring",
            value === id
              ? "border-foreground bg-foreground text-background"
              : "bg-card hover:bg-accent",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
