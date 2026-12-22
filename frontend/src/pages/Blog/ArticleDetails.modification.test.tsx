import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import { ARTICLE, ARTICLE_DE_L_AUTEUR } from "../../test/articles";
import {
  preparerLeDetail,
  reponseArticle,
  rendreLeDetail,
} from "../../test/articleDetails";
import { commentaire } from "../../test/commentaires";
import {
  appelCommentaires,
  appelReseau,
  reponse,
  reponsePage,
} from "../../test/reseau";
import { rangerLeCas } from "../../test/rendu";

beforeEach(preparerLeDetail);
afterEach(rangerLeCas);

describe("ArticleDetails : modification par l'auteur", () => {
  const BOUTON_MODIFIER = { name: "Modifier" };

  it("ne propose ni modification ni suppression à qui n'a pas écrit l'article", async () => {
    rendreLeDetail();

    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", BOUTON_MODIFIER),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Supprimer" }),
    ).not.toBeInTheDocument();
  });

  it("ne propose de masquer un commentaire qu'à l'auteur de l'article", async () => {
    const avis = commentaire({
      id: 5,
      author: "Marie Curie",
      created_at: "2026-09-02T10:00:00Z",
    });
    appelCommentaires.mockResolvedValue(reponsePage([avis]));
    const masquer = { name: /Masquer le commentaire/ };

    rendreLeDetail();
    await screen.findByText(avis.content);
    expect(screen.queryByRole("button", masquer)).not.toBeInTheDocument();

    cleanup();
    appelReseau.mockResolvedValue(reponseArticle(ARTICLE_DE_L_AUTEUR));
    rendreLeDetail();

    expect(await screen.findByRole("button", masquer)).toBeInTheDocument();
  });

  it("garde le focus dans la page quand l'article, supprimé ailleurs, devient introuvable", async () => {
    appelReseau
      .mockResolvedValueOnce(reponseArticle(ARTICLE_DE_L_AUTEUR))
      .mockResolvedValue(reponse(404));
    rendreLeDetail();
    await userEvent.click(await screen.findByRole("button", { name: "Supprimer" }));
    const fenetre = within(screen.getByRole("dialog"));
    await userEvent.click(fenetre.getByRole("button", { name: "Supprimer" }));
    await waitFor(() =>
      expect(fenetre.getByRole("alert")).toHaveTextContent("Cet article n'est plus disponible"),
    );

    await userEvent.click(fenetre.getByRole("button", { name: "Annuler" }));

    expect(await screen.findByText("Article introuvable")).toBeInTheDocument();
    expect(document.body).not.toHaveFocus();
  });

  it("affiche l'article enregistré sans le recharger", async () => {
    const enregistre = {
      ...ARTICLE_DE_L_AUTEUR,
      title: "Titre corrigé",
      content: "Le texte corrigé de l'article.",
    };
    appelReseau
      .mockResolvedValueOnce(reponseArticle(ARTICLE_DE_L_AUTEUR))
      .mockResolvedValueOnce(reponse(200, enregistre));
    rendreLeDetail();

    await userEvent.click(await screen.findByRole("button", BOUTON_MODIFIER));
    const fenetre = within(screen.getByRole("dialog"));
    const titre = fenetre.getByLabelText("Titre de l'article");
    expect(titre).toHaveValue(ARTICLE.title);

    await userEvent.clear(titre);
    await userEvent.type(titre, enregistre.title);
    const contenu = fenetre.getByLabelText("Contenu de l'article");
    await userEvent.clear(contenu);
    await userEvent.type(contenu, enregistre.content);
    await userEvent.click(
      fenetre.getByRole("button", { name: "Enregistrer les modifications" }),
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: enregistre.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(enregistre.content)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Titre de l'article"),
    ).not.toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledTimes(2);
  });
});
