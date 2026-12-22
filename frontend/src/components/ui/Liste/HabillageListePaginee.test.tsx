import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import HabillageListePaginee from "./HabillageListePaginee";
import MainLayout from "../../../layouts/MainLayout";
import { perdreLeFocus } from "../../../test/focus";

const liste = (
  chargement: boolean,
  resteUnePage: boolean,
  erreur: string | null = null,
  nombre: number | null = 12,
  onReessayer: () => void = () => {},
) => (
  <HabillageListePaginee
    nombre={nombre}
    messageSiVide="Rien."
    libelleVoirPlus="Voir plus"
    erreur={erreur}
    resteUnePage={resteUnePage}
    chargement={chargement}
    onVoirPlus={() => {}}
    onReessayer={onReessayer}
  >
    <ul />
  </HabillageListePaginee>
);

const voirPlus = () => screen.getByRole("button", { name: "Voir plus" });

function attendreLaSuite() {
  const { rerender } = render(liste(false, true));
  act(() => voirPlus().focus());
  rerender(liste(true, true));
  perdreLeFocus();
  return rerender;
}

afterEach(cleanup);

describe("HabillageListePaginee : Réessayer", () => {
  it("propose Réessayer sur la première page en échec et relance au clic", async () => {
    const reessayer = vi.fn();
    render(liste(false, false, "Le service est indisponible.", null, reessayer));

    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));

    expect(reessayer).toHaveBeenCalledTimes(1);
  });

  it("propose Réessayer quand un ajout s'affiche sur une première page en échec", () => {
    render(liste(false, false, "Le service est indisponible.", 1));

    expect(screen.getByRole("button", { name: "Réessayer" })).toBeInTheDocument();
  });

  it("donne le focus au début de la liste quand la reprise réussit", () => {
    const echec = "Le service est indisponible.";
    const { rerender } = render(liste(false, false, echec, null));
    act(() => screen.getByRole("button", { name: "Réessayer" }).focus());
    rerender(liste(true, false, echec, null));

    rerender(liste(false, false, null, 3));

    expect(screen.getByRole("status")).toHaveFocus();
  });

  it("ne propose pas Réessayer quand une page suivante échoue", () => {
    render(liste(false, true, "Le service est indisponible."));

    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument();
    expect(voirPlus()).toBeInTheDocument();
  });
});

describe("HabillageListePaginee : focus après « Voir plus »", () => {
  it("le rend au bouton quand il reste une page", () => {
    const rerender = attendreLaSuite();

    rerender(liste(false, true));

    expect(voirPlus()).toHaveFocus();
  });

  it("le donne à la fin de la liste quand la dernière page retire le bouton", () => {
    const rerender = attendreLaSuite();

    rerender(liste(false, false));

    expect(screen.getByText("Fin de la liste.")).toHaveFocus();
  });

  it("n'annonce pas la fin d'une liste en attente ou en échec", () => {
    const { rerender } = render(liste(true, false));
    expect(screen.queryByText("Fin de la liste.")).not.toBeInTheDocument();

    rerender(liste(false, false, "Service indisponible."));

    expect(screen.queryByText("Fin de la liste.")).not.toBeInTheDocument();
  });
});

describe("HabillageListePaginee : premier chargement", () => {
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

    rerender(gabarit(liste(true, false, null, null)));

    const zoneDeLaListe = screen
      .getAllByRole("status")
      .find((zone) => zone !== annonce);
    expect(annonce).toHaveTextContent("Chargement…");
    expect(zoneDeLaListe).toBeEmptyDOMElement();

    rerender(gabarit(liste(false, false, null, 0)));

    expect(annonce).toBeEmptyDOMElement();
    expect(zoneDeLaListe).toBeInTheDocument();
    expect(zoneDeLaListe).toHaveTextContent("Rien.");
  });
});
