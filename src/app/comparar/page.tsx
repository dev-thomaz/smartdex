import type { Metadata } from "next";
import { Suspense } from "react";

import { collectionCatalog } from "@/features/collection/catalog";
import { getComparisonDexes } from "@/features/collection/comparison-catalog";
import { CollectionShell } from "@/features/collection/components/collection-shell";
import { ComparisonView } from "@/features/collection/components/comparison-view";

export const metadata: Metadata = { title: "Comparar coleções" };

export default function ComparisonPage() {
  return (
    <CollectionShell>
      <Suspense fallback={<p role="status">Abrindo comparativo…</p>}>
        <ComparisonView species={collectionCatalog.species} dexes={getComparisonDexes()} />
      </Suspense>
    </CollectionShell>
  );
}
