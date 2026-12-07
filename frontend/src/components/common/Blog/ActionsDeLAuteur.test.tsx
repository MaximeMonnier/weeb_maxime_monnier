import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ActionsDeLAuteur from "./ActionsDeLAuteur";
import { listeRetenue, retenirLaListe } from "../../../lib/memoireDesListes";
import { ARTICLE } from "../../../test/articles";
import { simulerLesDialogues } from "../../../test/modale";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  reponseDifferee,
  retablirLeReseau,
} from "../../../test/reseau";

const SUPPRIMER = { name: "Supprimer" };

function afficher() {
  const router = createMemoryRouter(
    [
      {
        path: "/articles/1",
        element: (
          <ActionsDeLAuteur article={{ ...ARTICLE, is_author: true }} onUpdated={() => {}} />
        ),
      },
      { path: "/blog", element: <p>Liste des articles</p> },
      { path: "/ailleurs", element: <p>Page ailleurs</p> },
    ],
    { initialEntries: ["/articles/1"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

// Page et fenêtre ont un bouton du même nom : celui de la fenêtre confirme.
async function confirmerLaSuppression() {
  await userEvent.click(screen.getByRole("button", SUPPRIMER));
  const fenetre = within(screen.getByRole("dialog", { name: "Supprimer l'article" }));
  await userEvent.click(fenetre.getByRole("button", SUPPRIMER));
}

beforeEach(() => {
  simulerLesDialogues();
  couperLeReseau();
});

afterEach(() => {
  cleanup();
  retablirLeReseau();
});

describe("ActionsDeLAuteur — suppression", () => {
  it("ne ramène pas qui a quitté la page", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValue(promesse);
    const router = afficher();

    await confirmerLaSuppression();
    await act(() => router.navigate("/ailleurs"));
    livrer(reponse(204));
    await act(async () => {});

    expect(screen.getByText("Page ailleurs")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/ailleurs");
  });

  it("oublie les listes lues : le retour arrière y montrerait l'article effacé", async () => {
    appelReseau.mockResolvedValue(reponse(204));
    retenirLaListe("a", "/articles/", {});
    afficher();

    await confirmerLaSuppression();

    expect(await screen.findByText("Liste des articles")).toBeInTheDocument();
    expect(listeRetenue("a", "/articles/")).toBeUndefined();
  });
});
