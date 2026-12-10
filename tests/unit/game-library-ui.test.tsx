// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage from "@/app/page";
import { GameLibrary } from "@/features/library/components/game-library";
import { getLibraryCards } from "@/features/library/library";
import { closeDB, writeCollection } from "@/lib/storage/db";
import { resetCollectionStore, useCollectionStore } from "@/stores/collection-store";

vi.mock("next/image", () => ({ default: () => <span /> }));
vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "light", resolvedTheme: "light", setTheme: vi.fn() }),
}));

beforeEach(async () => {
  await closeDB();
  globalThis.indexedDB = new IDBFactory();
  resetCollectionStore();
  await useCollectionStore.getState().hydrate();
});
afterEach(cleanup);

const cardFor = (name: string) =>
  within(screen.getByRole("region", { name: /^Geração III\b/ })).getByRole("link", {
    name: new RegExp(`^Pokémon ${name}`),
  });

describe("GameLibrary", () => {
  it("shows every game as a link to its Pokédex with 0 / total progress", () => {
    render(<GameLibrary cards={getLibraryCards()} />);
    const firered = cardFor("FireRed");
    expect(firered.getAttribute("href")).toBe("/firered");
    expect(within(firered).getByText("/ 151 Pokémon")).toBeTruthy();
    expect(within(firered).getByRole("progressbar").getAttribute("aria-valuetext")).toBe(
      "0 de 151 obtidos",
    );
    expect(screen.getByRole("heading", { name: /Geração I\b/ })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Jogos com progresso" })).toBeNull();
  });

  it("updates a card when a Pokémon is caught, without touching its sibling", async () => {
    render(<GameLibrary cards={getLibraryCards()} />);
    await act(() => useCollectionStore.getState().setCaught("firered", 1, true));
    expect(within(cardFor("FireRed")).getByRole("progressbar").getAttribute("aria-valuetext")).toBe(
      "1 de 151 obtidos",
    );
    expect(
      within(cardFor("LeafGreen")).getByRole("progressbar").getAttribute("aria-valuetext"),
    ).toBe("0 de 151 obtidos");
  });

  it("filters instantly by name and by generation", async () => {
    render(<GameLibrary cards={getLibraryCards()} />);
    await userEvent.type(screen.getByLabelText("Buscar jogo pelo nome"), "sword");
    expect(await screen.findByText("1 jogo")).toBeTruthy();
    await userEvent.clear(screen.getByLabelText("Buscar jogo pelo nome"));
    await userEvent.click(screen.getByRole("radio", { name: "Ger. IX" }));
    expect(await screen.findByText("3 jogos")).toBeTruthy();
  });
});

describe("HomePage", () => {
  it("highlights saved collections by recency while keeping their original cards", async () => {
    await writeCollection({
      gameId: "firered",
      caught: [1, 252],
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
    await writeCollection({
      gameId: "leafgreen",
      caught: [7],
      updatedAt: "2026-01-03T00:00:00.000Z",
    });
    await writeCollection({ gameId: "emerald", caught: [], updatedAt: "2026-01-04T00:00:00.000Z" });
    resetCollectionStore();
    render(<HomePage />);
    await act(() => useCollectionStore.getState().hydrate());

    const highlights = screen.getByRole("region", { name: "Jogos com progresso" });
    const shortcuts = within(highlights).getAllByRole("link");
    expect(shortcuts.map((link) => link.getAttribute("href"))).toEqual(["/leafgreen", "/firered"]);
    expect(within(shortcuts[0]).getByText("1 Pokémon obtido")).toBeTruthy();
    expect(within(shortcuts[1]).getByText("2 Pokémon obtidos")).toBeTruthy();

    expect(cardFor("FireRed").getAttribute("href")).toBe("/firered");
    expect(cardFor("Emerald")).toBeTruthy();

    await userEvent.type(screen.getByLabelText("Buscar jogo pelo nome"), "sword");
    expect(await screen.findByText("1 jogo")).toBeTruthy();
    expect(within(highlights).getAllByRole("link")).toHaveLength(2);

    await act(() => useCollectionStore.getState().setCaught("leafgreen", 7, false));
    expect(within(highlights).getAllByRole("link")).toHaveLength(1);
  });
});
