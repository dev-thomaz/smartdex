// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { collectionCatalog, getTrackerDex } from "@/features/collection/catalog";
import { getComparisonCatalogs } from "@/features/collection/comparison-catalog";
import { ComparisonView } from "@/features/collection/components/comparison-view";
import { TrackerView } from "@/features/collection/components/tracker-view";
import { closeDB } from "@/lib/storage/db";
import { resetCollectionStore, useCollectionStore } from "@/stores/collection-store";

vi.mock("next/image", () => ({ default: () => <span /> }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("destino=firered"),
}));

beforeEach(async () => {
  await closeDB();
  globalThis.indexedDB = new IDBFactory();
  resetCollectionStore();
  await useCollectionStore.getState().hydrate();
});
afterEach(cleanup);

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

  it("offers only other sources with progress and shows compatible missing species", async () => {
    const user = userEvent.setup();
    await useCollectionStore.getState().importCollections(
      {
        "lets-go-pikachu": { caught: [109, 1, 808], updatedAt: "" },
        firered: { caught: [1], updatedAt: "" },
        "pokemon-home": { caught: [252, 1025], updatedAt: "" },
      },
      "merge",
    );
    render(
      <ComparisonView species={collectionCatalog.species} catalogs={getComparisonCatalogs()} />,
    );

    const destination = screen.getByRole<HTMLSelectElement>("combobox", { name: /Destino/ });
    expect(destination.value).toBe("firered");
    const source = screen.getByRole("combobox", { name: /Origem/ });
    expect(
      new Set(
        within(source)
          .getAllByRole<HTMLOptionElement>("option")
          .map((option) => option.value),
      ),
    ).toEqual(new Set(["", "lets-go-pikachu", "pokemon-home"]));
    await user.selectOptions(source, "lets-go-pikachu");
    expect(screen.getByText("Koffing")).toBeTruthy();
    expect(screen.queryByText("Bulbasaur")).toBeNull();
    expect(screen.queryByText("Meltan")).toBeNull();

    await act(() => useCollectionStore.getState().setCaught("firered", 109, true));
    expect(screen.getByText("Nenhum Pokémon da origem está faltando no destino.")).toBeTruthy();

    await user.selectOptions(source, "pokemon-home");
    const dex = screen.getByRole<HTMLSelectElement>("combobox", { name: "Pokédex do destino" });
    expect(dex.value).toBe("kanto");
    expect(screen.queryByText("Treecko")).toBeNull();
    await user.selectOptions(dex, "national");
    expect(screen.getByText("Treecko")).toBeTruthy();

    await user.selectOptions(destination, "lets-go-pikachu");
    expect(
      within(source)
        .getAllByRole<HTMLOptionElement>("option")
        .map((option) => option.value),
    ).not.toContain("lets-go-pikachu");
  });

  it("records Muk's forms separately and uses the selected destination dex for exact matches", async () => {
    const user = userEvent.setup();
    await useCollectionStore.getState().setCaught("pokemon-home", 89, true);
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
    await user.selectOptions(
      screen.getByRole("combobox", { name: /Destino/ }),
      "brilliant-diamond",
    );
    await user.selectOptions(screen.getByRole("combobox", { name: /Origem/ }), "pokemon-home");
    expect(screen.queryByText("Muk")).toBeNull();
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Pokédex do destino" }),
      "national",
    );
    const unconfirmed = screen.getByRole("region", { name: "Formas sem registro no destino" });
    expect(within(unconfirmed).getByText("De Alola")).toBeTruthy();
    expect(within(unconfirmed).queryByText("Forma padrão")).toBeNull();
    expect(screen.getByText("1 Pokémon encontrado")).toBeTruthy();
    expect(screen.getByText("Forma padrão")).toBeTruthy();
  });
});
