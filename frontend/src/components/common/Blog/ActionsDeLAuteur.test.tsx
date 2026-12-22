import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  act,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ActionsDeLAuteur from "./ActionsDeLAuteur";
import { cleArticle, cleDeListe, queryClient } from "../../../lib/queryClient";
import { ARTICLE, ARTICLE_DE_L_AUTEUR, CODE, DESIGN } from "../../../test/articles";
import type { Article } from "../../../types/article";
import { simulerLesDialogues } from "../../../test/modale";
import { rangerLeCas, rendre } from "../../../test/rendu";
import {
  appelCategories,
  appelReseau,
  BASE,
  couperLeReseau,
  dernierAppel,
  reponse,
  reponseDifferee,
  repondreSelonLAdresse,
} from "../../../test/reseau";

const SUPPRIMER = { name: "Supprimer" };
const MODIFIER = { name: "Modifier" };
const ENREGISTRER = { name: "Enregistrer les modifications" };

// Garde l'article en état, comme la page : sans article à jour, la fenêtre rouverte ne se remonterait pas.
function Hote({ initial }: { initial: Article }) {
  const [article, setArticle] = useState(initial);
  return (
    <>
      <h1>{article.title}</h1>
      <ActionsDeLAuteur article={article} onUpdated={setArticle} />
    </>
  );
}

function afficher(article: Article = ARTICLE_DE_L_AUTEUR) {
  const router = createMemoryRouter(
    [
      { path: "/articles/1", element: <Hote initial={article} /> },
      { path: "/blog", element: <p>Liste des articles</p> },
      { path: "/ailleurs", element: <p>Page ailleurs</p> },
    ],
    { initialEntries: ["/ailleurs", "/articles/1"] },
  );
  rendre(<RouterProvider router={router} />);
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

const perime = () => queryClient.getQueryState(cleArticle(ARTICLE.id))?.isInvalidated;

beforeEach(() => {
  simulerLesDialogues();
  couperLeReseau();
  repondreSelonLAdresse();
});

afterEach(rangerLeCas);

describe("ActionsDeLAuteur : modification", () => {
  it("ne lit pas les catégories tant que l'auteur ne modifie pas", async () => {
    afficher();

    await screen.findByRole("button", MODIFIER);

    expect(appelCategories).not.toHaveBeenCalled();
  });

  it("coche dans la fenêtre de modification les catégories de l'article", async () => {
    appelCategories.mockResolvedValue(reponse(200, [DESIGN, CODE]));
    afficher({ ...ARTICLE_DE_L_AUTEUR, categories: [CODE] });

    await userEvent.click(await screen.findByRole("button", MODIFIER));

    const groupe = within(
      await screen.findByRole("group", { name: "Catégories" }),
    );
    expect(groupe.getByLabelText(DESIGN.name)).not.toBeChecked();
    expect(groupe.getByLabelText(CODE.name)).toBeChecked();
  });

  it("garde la fenêtre ouverte tant que l'enregistrement est en cours", async () => {
    const enregistre = { ...ARTICLE_DE_L_AUTEUR, title: "Titre corrigé" };
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValueOnce(promesse);
    afficher();

    await userEvent.click(await screen.findByRole("button", MODIFIER));
    const fenetre = within(screen.getByRole("dialog"));
    await userEvent.click(fenetre.getByRole("button", ENREGISTRER));
    await userEvent.click(fenetre.getByRole("button", { name: "Fermer" }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();

    livrer(reponse(200, enregistre));

    expect(
      await screen.findByRole("heading", { level: 1, name: enregistre.title }),
    ).toBeInTheDocument();
    // La fenêtre se ferme dans un effet, après le rendu du nouveau titre.
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("garde ouverte et verrouillée la fenêtre rouverte tant que l'envoi d'avant est en vol", async () => {
    const enregistre = {
      ...ARTICLE_DE_L_AUTEUR,
      title: "Titre corrigé",
      updated_at: "2026-09-02T10:00:00Z",
    };
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValueOnce(promesse);
    afficher();

    await userEvent.click(await screen.findByRole("button", MODIFIER));
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", ENREGISTRER),
    );
    // Le second Échap de Chrome, qui passe outre le refus de `cancel`.
    const fenetre = screen.getByRole("dialog") as HTMLDialogElement;
    act(() => fenetre.close());
    await userEvent.click(screen.getByRole("button", MODIFIER));
    const titre = () =>
      within(screen.getByRole("dialog")).getByLabelText("Titre de l'article");
    // Tapé maintenant, le texte serait effacé quand l'envoi d'avant aboutit.
    expect(titre()).toBeDisabled();
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Fermer" }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    livrer(reponse(200, enregistre));

    expect(
      await screen.findByRole("heading", { level: 1, name: enregistre.title }),
    ).toBeInTheDocument();
    // Rouverte sur l'ancien texte, elle effacerait l'enregistrement au suivant.
    await waitFor(() => expect(titre()).toBeEnabled());
    expect(titre()).toHaveValue(enregistre.title);
  });
});

describe("ActionsDeLAuteur : article supprimé ailleurs", () => {
  it("oublie les listes à l'enregistrement et périme l'article à la fermeture", async () => {
    queryClient.setQueryData(cleDeListe("/articles/", "a"), { pages: [], pageParams: [] });
    queryClient.setQueryData(cleArticle(ARTICLE.id), ARTICLE_DE_L_AUTEUR);
    appelReseau.mockResolvedValueOnce(reponse(404));
    afficher();
    await userEvent.click(await screen.findByRole("button", MODIFIER));
    const fenetre = within(screen.getByRole("dialog"));

    await userEvent.click(fenetre.getByRole("button", ENREGISTRER));

    await waitFor(() =>
      expect(queryClient.getQueryData(cleDeListe("/articles/", "a"))).toBeUndefined(),
    );
    expect(fenetre.getByText(/Cet article n'est plus disponible/)).toBeInTheDocument();
    expect(perime()).toBe(false);

    await userEvent.click(fenetre.getByRole("button", { name: "Fermer" }));

    await waitFor(() => expect(perime()).toBe(true));
  });
});

describe("ActionsDeLAuteur : suppression", () => {
  it("ferme la confirmation sans rien envoyer à l'annulation", async () => {
    afficher();
    const fenetre = await ouvrirLaConfirmation();

    await userEvent.click(fenetre.getByRole("button", { name: "Annuler" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(appelReseau).not.toHaveBeenCalled();
  });

  it("supprime l'article puis mène au blog", async () => {
    const router = afficher();
    const fenetre = await ouvrirLaConfirmation();
    appelReseau.mockResolvedValueOnce(reponse(204));

    await userEvent.click(fenetre.getByRole("button", SUPPRIMER));

    expect(await screen.findByText("Liste des articles")).toBeInTheDocument();
    const { url, options } = dernierAppel();
    expect(url).toBe(`${BASE}/articles/1/`);
    expect(options.method).toBe("DELETE");

    // « Précédent » ne rouvre pas l'article effacé.
    await act(() => router.navigate(-1));
    expect(screen.getByText("Page ailleurs")).toBeInTheDocument();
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
    [404, "Cet article n'est plus disponible : il a été retiré ou supprimé entre-temps."],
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

    // Rouverte, la fenêtre ne montre plus le refus d'avant.
    await userEvent.click(fenetre.getByRole("button", { name: "Annuler" }));
    const rouverte = await ouvrirLaConfirmation();
    expect(rouverte.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("oublie les listes sur un 404 et périme l'article à la fermeture", async () => {
    queryClient.setQueryData(cleDeListe("/articles/", "a"), { pages: [], pageParams: [] });
    queryClient.setQueryData(cleArticle(ARTICLE.id), ARTICLE_DE_L_AUTEUR);
    const router = afficher();
    const fenetre = await ouvrirLaConfirmation();
    appelReseau.mockResolvedValueOnce(reponse(404));

    await userEvent.click(fenetre.getByRole("button", SUPPRIMER));

    await waitFor(() =>
      expect(queryClient.getQueryData(cleDeListe("/articles/", "a"))).toBeUndefined(),
    );
    // Nouveau rendu : le message tient, et l'article n'est pas encore relu.
    await act(() => router.navigate("/articles/1"));
    expect(fenetre.getByRole("alert")).toHaveTextContent("Cet article n'est plus disponible");
    expect(perime()).toBe(false);

    await userEvent.click(fenetre.getByRole("button", { name: "Annuler" }));

    expect(perime()).toBe(true);
  });

  it("périme l'article sans attendre quand le 404 arrive fenêtre fermée", async () => {
    queryClient.setQueryData(cleArticle(ARTICLE.id), ARTICLE_DE_L_AUTEUR);
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValueOnce(promesse);
    afficher();

    await confirmerLaSuppression();
    // Le second Échap de Chrome, qui passe outre le refus de `cancel`.
    act(() => (screen.getByRole("dialog") as HTMLDialogElement).close());
    livrer(reponse(404));

    await waitFor(() => expect(perime()).toBe(true));
  });

  it("ne ramène pas qui a quitté la page, mais oublie quand même l'article et les listes", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValue(promesse);
    queryClient.setQueryData(cleDeListe("/articles/", "a"), { pages: [], pageParams: [] });
    queryClient.setQueryData(cleArticle(ARTICLE.id), ARTICLE_DE_L_AUTEUR);
    const router = afficher();

    await confirmerLaSuppression();
    await act(() => router.navigate("/ailleurs"));
    livrer(reponse(204));
    await act(async () => {});

    expect(screen.getByText("Page ailleurs")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/ailleurs");
    expect(queryClient.getQueryData(cleDeListe("/articles/", "a"))).toBeUndefined();
    expect(queryClient.getQueryData(cleArticle(ARTICLE.id))).toBeUndefined();
  });
});
