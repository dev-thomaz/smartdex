import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getTrackerDex } from "@/features/collection/catalog";
import { CollectionShell } from "@/features/collection/components/collection-shell";
import { TrackerView } from "@/features/collection/components/tracker-view";
import { isTrackerId, TRACKER_IDS } from "@/features/games/config";

export const metadata: Metadata = { title: "Coleção" };

export function generateStaticParams() {
  return TRACKER_IDS.map((tracker) => ({ tracker }));
}

export default function TrackerPage({ params }: PageProps<"/colecoes/[tracker]">) {
  return (
    <CollectionShell>
      <Suspense fallback={<p role="status">Carregando coleção…</p>}>
        <TrackerContent params={params} />
      </Suspense>
    </CollectionShell>
  );
}

async function TrackerContent({ params }: Pick<PageProps<"/colecoes/[tracker]">, "params">) {
  const { tracker } = await params;
  if (!isTrackerId(tracker)) notFound();
  return <TrackerView id={tracker} {...getTrackerDex(tracker)} />;
}
