import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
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
  dernierAppel,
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

// Page et fenêtre ont un bouton du même nom : chercher dans la fenêtre.
async function ouvrirLaConfirmation() {
  await userEvent.click(screen.getByRole("button", SUPPRIMER));
  return within(screen.getByRole("dialog", { name: "Supprimer l'article" }));
}

async function confirmerLaSuppression() {
  const fenetre = await ouvrirLaConfirmation();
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
  it("ferme la confirmation sans rien envoyer à l'annulation", async () => {
    afficher();
    const fenetre = await ouvrirLaConfirmation();

    await userEvent.click(fenetre.getByRole("button", { name: "Annuler" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(appelReseau).not.toHaveBeenCalled();
  });

  it("supprime l'article puis mène au blog", async () => {
    afficher();
    const fenetre = await ouvrirLaConfirmation();
    appelReseau.mockResolvedValueOnce(reponse(204));

    await userEvent.click(fenetre.getByRole("button", SUPPRIMER));

    expect(await screen.findByText("Liste des articles")).toBeInTheDocument();
    const { url, options } = dernierAppel();
    expect(url).toBe(`${import.meta.env.VITE_API_URL}/articles/1/`);
    expect(options.method).toBe("DELETE");
  });

  it("verrouille la confirmation tant que la suppression est en cours", async () => {
    afficher();
    const fenetre = await ouvrirLaConfirmation();
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValueOnce(promesse);

    await userEvent.click(fenetre.getByRole("button", SUPPRIMER));

    expect(fenetre.getByRole("button", SUPPRIMER)).toBeDisabled();
    expect(fenetre.getByRole("button", { name: "Annuler" })).toBeDisabled();
    // Échap n'atteint le dialog que par cet événement.
    const echap = new Event("cancel", { cancelable: true });
    screen.getByRole("dialog").dispatchEvent(echap);
    expect(echap.defaultPrevented).toBe(true);

    livrer(reponse(204));

    expect(await screen.findByText("Liste des articles")).toBeInTheDocument();
  });

  it.each([
    [403, "Vous n'avez pas les droits nécessaires pour cette action."],
    [404, "Cet article n'existe plus : il a été supprimé entre-temps."],
  ])("traduit un refus %i dans la fenêtre", async (status, message) => {
    afficher();
    const fenetre = await ouvrirLaConfirmation();
    appelReseau.mockResolvedValueOnce(
      reponse(status, { detail: "Refus en anglais." }),
    );

    await userEvent.click(fenetre.getByRole("button", SUPPRIMER));

    await waitFor(() =>
      expect(fenetre.getByRole("alert")).toHaveTextContent(message),
    );
    expect(fenetre.getByRole("button", SUPPRIMER)).toBeEnabled();
    expect(screen.queryByText("Liste des articles")).not.toBeInTheDocument();
  });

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
