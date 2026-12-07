import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import HabillageListePaginee from "./HabillageListePaginee";
import { perdreLeFocus } from "../../../test/focus";

const liste = (
  chargement: boolean,
  pageSuivante: number | null,
  erreur: string | null = null,
) => (
  <HabillageListePaginee
    nombre={12}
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
