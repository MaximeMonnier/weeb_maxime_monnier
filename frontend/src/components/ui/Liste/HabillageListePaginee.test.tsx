import { afterEach, describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import HabillageListePaginee from "./HabillageListePaginee";
import MainLayout from "../../../layouts/MainLayout";
import { perdreLeFocus } from "../../../test/focus";

const liste = (
  chargement: boolean,
  pageSuivante: number | null,
  erreur: string | null = null,
  nombre: number | null = 12,
) => (
  <HabillageListePaginee
    nombre={nombre}
    messageSiVide="Rien."
    libelleVoirPlus="Voir plus"
    erreur={erreur}
    pageSuivante={pageSuivante}
    chargement={chargement}
    onVoirPlus={() => {}}
  >
    <ul />
  </HabillageListePaginee>
);

const voirPlus = () => screen.getByRole("button", { name: "Voir plus" });

function attendreLaSuite() {
  const { rerender } = render(liste(false, 2));
  act(() => voirPlus().focus());
  rerender(liste(true, 2));
  perdreLeFocus();
  return rerender;
}

afterEach(cleanup);

describe("HabillageListePaginee — focus après « Voir plus »", () => {
  it("le rend au bouton quand il reste une page", () => {
    const rerender = attendreLaSuite();

    rerender(liste(false, 3));

    expect(voirPlus()).toHaveFocus();
  });

  it("le donne à la fin de la liste quand la dernière page retire le bouton", () => {
    const rerender = attendreLaSuite();

    rerender(liste(false, null));

    expect(screen.getByText("Fin de la liste.")).toHaveFocus();
  });

  it("n'annonce pas la fin d'une liste en attente ou en échec", () => {
    const { rerender } = render(liste(true, null));
    expect(screen.queryByText("Fin de la liste.")).not.toBeInTheDocument();

    rerender(liste(false, null, "Service indisponible."));

    expect(screen.queryByText("Fin de la liste.")).not.toBeInTheDocument();
  });
});

describe("HabillageListePaginee — premier chargement", () => {
  it("l'annonce dans la zone du gabarit, puis la liste vide dans la sienne", () => {
    const gabarit = (contenu: ReactNode) => (
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/" element={contenu} />
          </Route>
        </Routes>
      </MemoryRouter>
    );
    const { rerender } = render(gabarit(null));
    const annonce = screen.getByRole("status");
    expect(annonce).toBeEmptyDOMElement();

    rerender(gabarit(liste(true, null, null, null)));

    const zoneDeLaListe = screen
      .getAllByRole("status")
      .find((zone) => zone !== annonce);
    expect(annonce).toHaveTextContent("Chargement…");
    expect(zoneDeLaListe).toBeEmptyDOMElement();

    rerender(gabarit(liste(false, null, null, 0)));

    expect(annonce).toBeEmptyDOMElement();
    expect(zoneDeLaListe).toBeInTheDocument();
    expect(zoneDeLaListe).toHaveTextContent("Rien.");
  });
});
