import type { OwnedForms } from "@/types/domain";

export function mergeOwnedForms(
  base: OwnedForms,
  incoming: OwnedForms,
  caught: ReadonlySet<number>,
) {
  const merged: [number, number[]][] = [];
  for (const id of caught) {
    const forms = new Set([...(base[id] ?? []), ...(incoming[id] ?? [])]);
    if (forms.size > 0) merged.push([id, [...forms].sort((a, b) => a - b)]);
  }
  return Object.fromEntries(merged);
}
