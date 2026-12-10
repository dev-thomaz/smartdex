import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ThemeToggle } from "@/components/layout/theme-toggle";

export function CollectionShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-10">
          <Link
            href="/jogos"
            className="flex min-h-11 items-center gap-2 rounded-xl px-2 font-semibold hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
            Biblioteca de jogos
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main id="conteudo" className="mx-auto max-w-7xl px-4 pt-6 pb-16 sm:px-6 lg:px-10 lg:pt-10">
        {children}
      </main>
    </div>
  );
}
