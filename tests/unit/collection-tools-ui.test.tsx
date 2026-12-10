// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { IDBFactory } from "fake-indexeddb";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { collectionCatalog, getTrackerDex } from "@/features/collection/catalog";
import { getComparisonCatalogs } from "@/features/collection/comparison-catalog";
import { ComparisonView } from "@/features/collection/components/comparison-view";
import { TrackerView } from "@/features/collection/components/tracker-view";
import { getCatalog } from "@/features/pokedex/catalog";
import { CatalogProvider } from "@/features/pokedex/catalog-context";
import { PokedexView } from "@/features/pokedex/components/pokedex-view";
import { closeDB } from "@/lib/storage/db";
import { resetCollectionStore, useCollectionStore } from "@/stores/collection-store";

vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("destino=firered"),
}));

// The Select scrolls its active option into view, an API jsdom lacks.
Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
  configurable: true,
  value: vi.fn(),
});

beforeEach(async () => {
  await closeDB();
  globalThis.indexedDB = new IDBFactory();
  resetCollectionStore();
  await useCollectionStore.getState().hydrate();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type User = ReturnType<typeof userEvent.setup>;

function gameSelector(name: RegExp) {
  return screen.getByRole<HTMLButtonElement>("combobox", { name });
}

async function openGameOptions(user: User, name: RegExp) {
  gameSelector(name).focus();
  await user.keyboard("{Enter}");
  return within(await screen.findByRole("listbox"));
}

async function chooseGame(user: User, selector: RegExp, name: string) {
  const list = await openGameOptions(user, selector);
  await user.click(list.getByRole("option", { name }));
}

describe("collection tools", () => {
  it("saves HOME species separately and filters GO to the released roster", async () => {
    const user = userEvent.setup();
    const home = render(<TrackerView id="pokemon-home" {...getTrackerDex("pokemon-home")} />);
    await user.type(screen.getByRole("searchbox"), "#1025");
    const pecharunt = await screen.findByRole("button", { name: "Pecharunt obtido" });
    await user.click(pecharunt);
    expect(pecharunt.getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("radio", { name: "Faltando" }));
    expect(screen.queryByRole("button", { name: "Pecharunt obtido" })).toBeNull();
    home.unmount();

    resetCollectionStore();
    await useCollectionStore.getState().hydrate();
    expect(useCollectionStore.getState().caught["pokemon-home"]).toEqual(new Set([1025]));

    render(<TrackerView id="pokemon-go" {...getTrackerDex("pokemon-go")} />);
    const search = screen.getByRole("searchbox");
    await user.type(search, "#1025");
    expect(await screen.findByText("Nenhum Pokémon encontrado.")).toBeTruthy();
    await user.clear(search);
    await user.type(search, "Ditto");
    await user.click(await screen.findByRole("button", { name: "Ditto obtido" }));
    expect(useCollectionStore.getState().caught["pokemon-go"]).toEqual(new Set([132]));
    expect(useCollectionStore.getState().caught["pokemon-home"]).toEqual(new Set([1025]));
  });

  it("clears only HOME after confirmation and allows previously marked forms to be marked again", async () => {
    const user = userEvent.setup();
    const store = useCollectionStore.getState;
    await store().toggleOwned("pokemon-home", 89, 10113);
    await store().toggleOwned("pokemon-home", 89, 89);
    await store().toggleOwned("pokemon-home", 89, 89);
    await store().setCaught("pokemon-home", 1025, true);
    await store().setCaught("sword", 403, true);
    await store().setCaught("pokemon-go", 132, true);
    const tracker = <TrackerView id="pokemon-home" {...getTrackerDex("pokemon-home")} />;
    const view = render(tracker);
    await user.click(screen.getByRole("radio", { name: "Tenho agora" }));
    await user.click(screen.getByRole("button", { name: "Limpar progresso" }));
    const dialog = screen.getByRole("dialog", { name: "Limpar progresso do Pokémon HOME?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(store().owned["pokemon-home"]).toEqual(new Set([89, 1025]));

    await user.click(screen.getByRole("button", { name: "Limpar progresso" }));
    await user.click(screen.getByRole("button", { name: "Limpar Pokémon HOME" }));
    await screen.findByRole("radio", { name: "Todos", checked: true });
    expect(store().caught["pokemon-home"]).toEqual(new Set());

    view.unmount();
    await closeDB();
    resetCollectionStore();
    await store().hydrate();
    expect(store().owned["pokemon-home"]).toEqual(new Set());
    expect(store().forms["pokemon-home"]).toEqual({});
    expect(store().knownForms["pokemon-home"]).toEqual({});
    expect(store().caught.sword).toEqual(new Set([403]));
    expect(store().caught["pokemon-go"]).toEqual(new Set([132]));
    render(tracker);
    await user.type(screen.getByRole("searchbox"), "Muk de Alola");
    await user.click(await screen.findByText("Formas"));
    await user.click(screen.getByRole("button", { name: "Muk De Alola obtido", pressed: false }));
    expect(store().forms["pokemon-home"]).toEqual({ 89: [10113] });
  });

  it("offers destinations and other sources with progress and shows compatible missing species", async () => {
    const user = userEvent.setup();
    await useCollectionStore.getState().importCollections(
      {
        "lets-go-pikachu": { caught: [109, 1, 808], owned: [109, 1, 808], updatedAt: "" },
        firered: { caught: [1], updatedAt: "" },
        "pokemon-home": { caught: [252, 1025], updatedAt: "" },
      },
      "merge",
    );
    render(
      <ComparisonView species={collectionCatalog.species} catalogs={getComparisonCatalogs()} />,
    );

    const destination = gameSelector(/Destino/);
    expect(within(destination).getByText("Pokémon FireRed")).toBeTruthy();
    expect(within(destination).getByAltText("").getAttribute("src")).toContain("/6.png");
    const destinations = await openGameOptions(user, /Destino/);
    expect(destinations.getAllByRole("option").map((option) => option.textContent)).toEqual(
      expect.arrayContaining(["Pokémon FireRed", "Pokémon Let's Go, Pikachu!", "Pokémon HOME"]),
    );
    expect(destinations.getAllByRole("option")).toHaveLength(4);
    await user.keyboard("{Escape}");

    const sources = await openGameOptions(user, /Origem/);
    expect(sources.getAllByRole("option")).toHaveLength(2);
    const pikachu = sources.getByRole("option", { name: "Pokémon Let's Go, Pikachu!" });
    expect(within(pikachu).getByAltText("").getAttribute("src")).toContain("/25.png");
    await user.click(pikachu);
    expect(within(gameSelector(/Origem/)).getByText("Pokémon Let's Go, Pikachu!")).toBeTruthy();
    expect(screen.getByText("Koffing")).toBeTruthy();
    expect(screen.queryByText("Bulbasaur")).toBeNull();
    expect(screen.queryByText("Meltan")).toBeNull();

    await act(() => useCollectionStore.getState().setCaught("firered", 109, true));
    expect(screen.getByText("Nenhum Pokémon da origem está faltando no destino.")).toBeTruthy();

    await chooseGame(user, /Origem/, "Pokémon HOME");
    const dexes = within(screen.getByRole("group", { name: "Pokédex do destino" }));
    expect(dexes.getByRole("button", { name: /Kanto/, pressed: true })).toBeTruthy();
    expect(screen.queryByText("Treecko")).toBeNull();
    await user.click(dexes.getByRole("button", { name: /Nacional/ }));
    expect(dexes.getByRole("button", { name: /Nacional/, pressed: true })).toBeTruthy();
    expect(screen.getByText("Treecko")).toBeTruthy();

    await chooseGame(user, /Destino/, "Pokémon Let's Go, Pikachu!");
    const changedSources = await openGameOptions(user, /Origem/);
    expect(changedSources.queryByRole("option", { name: "Pokémon Let's Go, Pikachu!" })).toBeNull();
    await user.click(changedSources.getByRole("option", { name: "Limpar seleção" }));
    expect(
      within(gameSelector(/Origem/)).getByText("Selecione uma coleção com progresso"),
    ).toBeTruthy();
  });

  it("leaves an unplayed destination from the link unselected and explains the progress rule", async () => {
    const user = userEvent.setup();
    await useCollectionStore.getState().setCaught("pokemon-go", 132, true);
    render(
      <ComparisonView species={collectionCatalog.species} catalogs={getComparisonCatalogs()} />,
    );

    expect(within(gameSelector(/Destino/)).getByText("Selecione um jogo ou coleção")).toBeTruthy();
    expect(
      screen.getByText(/apenas jogos e coleções com pelo menos um Pokémon obtido/i),
    ).toBeTruthy();
    expect(gameSelector(/Origem/).disabled).toBe(true);
    const destinations = await openGameOptions(user, /Destino/);
    expect(destinations.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Pokémon GO",
    ]);
    await user.keyboard("{Escape}");

    await act(() => useCollectionStore.getState().setCaught("firered", 1, true));
    expect(within(gameSelector(/Destino/)).getByText("Pokémon FireRed")).toBeTruthy();
    expect(gameSelector(/Origem/).disabled).toBe(false);
  });

  it("records Muk's forms separately and uses the selected destination dex for exact matches", async () => {
    const user = userEvent.setup();
    await useCollectionStore.getState().toggleOwned("pokemon-home", 89);
    await useCollectionStore.getState().setCaught("brilliant-diamond", 393, true);
    const home = render(<TrackerView id="pokemon-home" {...getTrackerDex("pokemon-home")} />);
    await user.type(screen.getByRole("searchbox"), "Muk de Alola");
    await user.click(await screen.findByText("Forma a informar"));
    await user.click(screen.getByRole("button", { name: "Muk De Alola obtido" }));
    await user.click(screen.getByRole("button", { name: "Muk Forma padrão obtido" }));
    expect(
      screen.getByRole("button", { name: "Muk De Alola obtido" }).getAttribute("aria-pressed"),
    ).toBe("true");
    home.unmount();

    render(
      <ComparisonView species={collectionCatalog.species} catalogs={getComparisonCatalogs()} />,
    );
    await chooseGame(user, /Destino/, "Pokémon Brilliant Diamond");
    await chooseGame(user, /Origem/, "Pokémon HOME");
    expect(screen.queryByText("Muk")).toBeNull();
    await user.click(
      within(screen.getByRole("group", { name: "Pokédex do destino" })).getByRole("button", {
        name: /Nacional/,
      }),
    );
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Selecionar Muk (De Alola)" }).disabled,
    ).toBe(true);
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Selecionar Muk (Forma padrão)" })
        .disabled,
    ).toBe(false);
    expect(screen.getByText("Forma sem registro no destino")).toBeTruthy();
  });

  it("compares registered Sword Pokémon to Sinnoh and edits availability in the same list", async () => {
    const user = userEvent.setup();
    await useCollectionStore.getState().importCollections(
      {
        sword: { caught: [255, 403, 404, 405], updatedAt: "" },
        "brilliant-diamond": { caught: [387, 404], updatedAt: "" },
      },
      "merge",
    );
    render(
      <ComparisonView species={collectionCatalog.species} catalogs={getComparisonCatalogs()} />,
    );
    await chooseGame(user, /Destino/, "Pokémon Brilliant Diamond");
    await chooseGame(user, /Origem/, "Pokémon Sword");

    expect(screen.queryByRole("button", { name: "Selecionar Luxio" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Selecionar Torchic" })).toBeNull();
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Selecionar Shinx" }).disabled,
    ).toBe(false);

    await user.click(screen.getByRole("button", { name: "Selecionar Shinx" }));
    await user.click(screen.getByRole("button", { name: "Desmarcar Shinx da Living Dex" }));
    await screen.findByRole("button", { name: "Marcar Shinx na Living Dex" });
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Selecionar Shinx" }).disabled,
    ).toBe(true);
    expect(screen.queryByRole("region", { name: /Selecionados/ })).toBeNull();
    expect(useCollectionStore.getState().caught.sword).toEqual(new Set([255, 403, 404, 405]));
    await user.click(screen.getByRole("button", { name: "Marcar Shinx na Living Dex" }));
    await screen.findByRole("button", { name: "Desmarcar Shinx da Living Dex" });

    await user.click(screen.getByRole("button", { name: "Selecionar todos" }));
    expect(screen.getByRole("region", { name: "Selecionados (2)" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("region", { name: /Selecionados/ })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Selecionar todos" }));
    await user.click(screen.getByRole("button", { name: "Remover Shinx da seleção" }));
    expect(screen.getByRole("region", { name: "Selecionados (1)" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Transferir" }));
    await screen.findByText("1 Pokémon encontrado");
    expect(useCollectionStore.getState().owned.sword).toEqual(new Set([255, 403, 404]));
    expect(useCollectionStore.getState().caught.sword).toEqual(new Set([255, 403, 404, 405]));
    expect(useCollectionStore.getState().owned["brilliant-diamond"]).toEqual(
      new Set([387, 404, 405]),
    );
    expect(useCollectionStore.getState().caught["brilliant-diamond"]).toEqual(
      new Set([387, 404, 405]),
    );
  });

  it("saves the batch in an empty HOME and updates the game only on the second transfer", async () => {
    const user = userEvent.setup();
    const store = useCollectionStore.getState;
    await store().importCollections(
      {
        sword: { caught: [403, 405], updatedAt: "" },
        "brilliant-diamond": { caught: [387], updatedAt: "" },
      },
      "merge",
    );
    const comparison = (
      <ComparisonView species={collectionCatalog.species} catalogs={getComparisonCatalogs()} />
    );
    const view = render(comparison);
    await chooseGame(user, /Destino/, "Pokémon Brilliant Diamond");
    await chooseGame(user, /Origem/, "Pokémon Sword");
    await user.click(screen.getByRole("checkbox", { name: "Intermediar pelo Pokémon HOME" }));
    await user.click(screen.getByRole("button", { name: "Selecionar todos" }));
    expect(screen.getByText("Pokémon Sword → Pokémon HOME")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Transferir para o HOME" }));
    await screen.findByRole("button", { name: "Marcar Shinx na Living Dex" });
    expect(store().owned.sword).toEqual(new Set());
    expect(store().caught.sword).toEqual(new Set([403, 405]));
    expect(store().caught["brilliant-diamond"]).toEqual(new Set([387]));
    expect(store().owned["brilliant-diamond"]).toEqual(new Set([387]));

    view.unmount();
    await closeDB();
    resetCollectionStore();
    await store().hydrate();
    expect(store().owned["pokemon-home"]).toEqual(new Set([403, 405]));
    render(comparison);
    await chooseGame(user, /Destino/, "Pokémon Brilliant Diamond");
    await chooseGame(user, /Origem/, "Pokémon HOME");
    expect(screen.queryByRole("checkbox", { name: "Intermediar pelo Pokémon HOME" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Selecionar todos" }));
    expect(screen.getByText("Pokémon HOME → Pokémon Brilliant Diamond")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Transferir" }));
    await screen.findByText("Nenhum Pokémon da origem está faltando no destino.");
    expect(store().owned["pokemon-home"]).toEqual(new Set());
    expect(store().caught["brilliant-diamond"]).toEqual(new Set([387, 403, 405]));
    expect(store().owned["brilliant-diamond"]).toEqual(new Set([387, 403, 405]));
  });

  it("keeps an existing HOME entry out of the batch without blocking the other selections", async () => {
    const user = userEvent.setup();
    const store = useCollectionStore.getState;
    await store().importCollections(
      {
        sword: { caught: [403, 405], updatedAt: "" },
        "brilliant-diamond": { caught: [387], updatedAt: "" },
        "pokemon-home": { caught: [403], updatedAt: "" },
      },
      "merge",
    );
    render(
      <ComparisonView species={collectionCatalog.species} catalogs={getComparisonCatalogs()} />,
    );
    await chooseGame(user, /Destino/, "Pokémon Brilliant Diamond");
    await chooseGame(user, /Origem/, "Pokémon Sword");
    await user.click(screen.getByRole("button", { name: "Selecionar todos" }));
    await user.click(screen.getByRole("checkbox", { name: "Intermediar pelo Pokémon HOME" }));
    expect(screen.getByRole("region", { name: "Selecionados (1)" })).toBeTruthy();
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Selecionar Shinx" }).disabled,
    ).toBe(true);
    expect(screen.getByText("Já está no Pokémon HOME")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Transferir para o HOME" }));
    await screen.findByRole("button", { name: "Marcar Luxray na Living Dex" });
    expect(store().owned.sword).toEqual(new Set([403]));
    expect(store().owned["pokemon-home"]).toEqual(new Set([403, 405]));
  });

  it("lets the whole HOME batch leave for Brilliant Diamond even when the game already owns a Pokémon", async () => {
    const user = userEvent.setup();
    const store = useCollectionStore.getState;
    await store().setCaught("pokemon-home", 403, true);
    await store().setCaught("pokemon-home", 405, true);
    await store().setCaught("brilliant-diamond", 387, true);
    await store().setCaught("brilliant-diamond", 405, true);
    await store().setCaught("brilliant-diamond", 405, false);
    const view = render(
      <ComparisonView species={collectionCatalog.species} catalogs={getComparisonCatalogs()} />,
    );
    await chooseGame(user, /Destino/, "Pokémon Brilliant Diamond");
    await chooseGame(user, /Origem/, "Pokémon HOME");
    await user.click(screen.getByRole("button", { name: "Selecionar todos" }));
    expect(screen.getByRole("region", { name: "Selecionados (2)" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Transferir" }));
    await screen.findByText("Nenhum Pokémon da origem está faltando no destino.");

    view.unmount();
    await closeDB();
    resetCollectionStore();
    await store().hydrate();
    expect(store().owned["pokemon-home"]).toEqual(new Set());
    expect(store().caught["pokemon-home"]).toEqual(new Set([403, 405]));
    expect(store().caught["brilliant-diamond"]).toEqual(new Set([387, 403, 405]));
    expect(store().owned["brilliant-diamond"]).toEqual(new Set([387, 405, 403]));
  });

  it("registers the Pokémon already owned in the selected Pokédex in one action", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const user = userEvent.setup();
    const store = useCollectionStore.getState;
    await store().importCollections(
      {
        "brilliant-diamond": {
          caught: [387],
          owned: [1, 77, 387, 403],
          forms: { 77: [77] },
          updatedAt: "",
        },
        "pokemon-home": { caught: [405], updatedAt: "" },
      },
      "merge",
    );
    const { entries, dexes, hasOutsideDex, exclusives } = getCatalog(
      "brilliant-diamond-shining-pearl",
    );
    const view = render(
      <CatalogProvider
        game="brilliant-diamond"
        entries={entries.filter(({ id }) => [1, 77, 387, 403, 405].includes(id))}
        dexes={dexes}
        hasOutsideDex={hasOutsideDex}
        exclusives={exclusives}
        coverage={null}
      >
        <PokedexView />
      </CatalogProvider>,
    );
    expect(screen.getByText(/Você tem 2 Pokémon na Living Dex/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Registrar da Living Dex" }));
    await screen.findByRole("button", {
      name: "Remover Shinx do registro da Pokédex",
      pressed: true,
    });
    expect(screen.queryByRole("button", { name: "Registrar da Living Dex" })).toBeNull();

    view.unmount();
    await closeDB();
    resetCollectionStore();
    await store().hydrate();
    expect(store().caught["brilliant-diamond"]).toEqual(new Set([77, 387, 403]));
    expect(store().owned["brilliant-diamond"]).toEqual(new Set([1, 77, 387, 403]));
    expect(store().forms["brilliant-diamond"]).toEqual({ 77: [77] });
    expect(store().owned["pokemon-home"]).toEqual(new Set([405]));
  });
});
