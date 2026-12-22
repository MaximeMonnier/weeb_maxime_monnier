import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ArticleDetails from "./ArticleDetails";
import MainLayout from "../../layouts/MainLayout";
import {
  ACTUALITES,
  ARTICLE,
  ARTICLE_DE_L_AUTEUR,
  TUTORIELS,
} from "../../test/articles";
import {
  ARTICLE_SUIVANT,
  preparerLeDetail,
  rendreLeDetail,
  reponseArticle,
} from "../../test/articleDetails";
import {
  appelReseau,
  BASE,
  reponse,
  reponseDifferee,
  SERVEUR_INJOIGNABLE,
  SERVICE_INDISPONIBLE,
} from "../../test/reseau";
import { rangerLeCas, rendre } from "../../test/rendu";
import { cleArticle, queryClient } from "../../lib/queryClient";

const CHARGEMENT = "Chargement…";
const INTROUVABLE = "Article introuvable";

const RETOUR_AUX_ARTICLES = { name: "Retour aux articles" };

// La première : la liste des commentaires, plus bas, a la sienne.
const premiereAlerte = () => screen.getAllByRole("alert")[0];

beforeEach(preparerLeDetail);
afterEach(rangerLeCas);

describe("ArticleDetails : article reçu", () => {
  it("affiche le titre, l'auteur, la date en français et le texte", async () => {
    rendreLeDetail();

    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();
    expect(screen.getByText(ARTICLE.content)).toBeInTheDocument();
    // En dur : recalculée par le même toLocaleDateString, l'attente recopierait le code testé.
    expect(screen.getByText("Par Jean Dupont le 01/09/2026")).toBeInTheDocument();
    expect(screen.queryByText("Brouillon")).not.toBeInTheDocument();
    expect(
      await screen.findByText("Aucun commentaire pour l'instant."),
    ).toBeInTheDocument();
    expect(screen.queryByText(CHARGEMENT)).not.toBeInTheDocument();
    expect(premiereAlerte()).toBeEmptyDOMElement();
    // L'adresse entière : sans barre finale, la production répond 301.
    expect(appelReseau).toHaveBeenCalledWith(
      `${BASE}/articles/1/`,
      expect.anything(),
    );
  });

  it("affiche les catégories de l'article", async () => {
    appelReseau.mockResolvedValueOnce(
      reponseArticle({
        ...ARTICLE,
        categories: [ACTUALITES, TUTORIELS],
      }),
    );
    rendreLeDetail();

    expect(
      await screen.findByRole("link", { name: "Actualités" }),
    ).toHaveAttribute("href", "/blog?category=actualites");
    expect(screen.getByRole("link", { name: "Tutoriels" })).toHaveAttribute(
      "href",
      "/blog?category=tutoriels",
    );
  });

  it("affiche Brouillon sur un brouillon de l'auteur", async () => {
    appelReseau.mockResolvedValueOnce(
      reponseArticle({
        ...ARTICLE_DE_L_AUTEUR,
        status: "draft",
        published_at: null,
      }),
    );
    rendreLeDetail();

    expect(await screen.findByText("Brouillon")).toBeInTheDocument();
  });

  it("affiche l'image au-dessus du titre", async () => {
    const COVER = "http://localhost:8000/media/articles/couverture.jpg";
    appelReseau.mockResolvedValueOnce(reponseArticle({ ...ARTICLE, cover: COVER }));
    rendreLeDetail();

    const titre = await screen.findByRole("heading", { level: 1 });
    const image = document.querySelector("img");
    expect(image).toHaveAttribute("src", COVER);
    expect(titre.previousElementSibling).toBe(image);
  });

  it("n'affiche aucune image quand l'article n'en a pas, ni celle écrite en Markdown", async () => {
    appelReseau.mockResolvedValueOnce(
      reponseArticle({ ...ARTICLE, content: "![x](https://example.com/x.jpg)" }),
    );
    rendreLeDetail();

    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });

  it("rend le contenu Markdown : un seul h1, sections, liste, gras et lien", async () => {
    appelReseau.mockResolvedValueOnce(
      reponseArticle({
        ...ARTICLE,
        content:
          "# Section\n\nPremier **gras**.\n\n- un\n- deux\n\n[Lien](https://example.com)",
      }),
    );
    rendreLeDetail();

    expect(
      await screen.findByRole("heading", { level: 2, name: "Section" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("gras").tagName).toBe("STRONG");
    const lien = screen.getByRole("link", { name: "Lien" });
    expect(lien).toHaveAttribute("href", "https://example.com");
    expect(lien).toHaveAttribute("rel", "nofollow ugc");
  });

  it("n'emmène jamais un lien du texte vers du javascript:", async () => {
    appelReseau.mockResolvedValueOnce(
      reponseArticle({ ...ARTICLE, content: "[Piège](javascript:alert(1))" }),
    );
    rendreLeDetail();

    const lien = await screen.findByText("Piège");
    expect(lien.getAttribute("href") ?? "").not.toMatch(/^\s*javascript:/i);
  });

  it("affiche une balise saisie dans le texte sans l'interpréter", async () => {
    appelReseau.mockResolvedValueOnce(
      reponseArticle({ ...ARTICLE, content: "Un mot <b>gras</b> ici." }),
    );
    rendreLeDetail();

    expect(
      await screen.findByText("Un mot <b>gras</b> ici."),
    ).toBeInTheDocument();
    expect(document.querySelector("b")).toBeNull();
  });

  it("annonce l'attente dans la zone déjà montée du gabarit", async () => {
    const defiler = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    try {
      const { promesse, livrer } = reponseDifferee();
      appelReseau.mockReturnValueOnce(promesse);
      rendre(
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route element={<MainLayout />}>
              <Route
                path="/"
                element={<Link to="/articles/1">Lire l'article</Link>}
              />
              <Route path="/articles/:id" element={<ArticleDetails />} />
            </Route>
          </Routes>
        </MemoryRouter>,
      );
      // La zone des commentaires a la sienne plus tard : cette référence-ci reste celle du gabarit.
      const annonce = screen.getByRole("status");
      expect(annonce).toBeEmptyDOMElement();

      await userEvent.click(screen.getByRole("link", { name: "Lire l'article" }));

      expect(annonce).toBeInTheDocument();
      expect(annonce).toHaveTextContent(CHARGEMENT);

      livrer(reponseArticle(ARTICLE));

      expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();
      await waitFor(() => expect(annonce).toBeEmptyDOMElement());
    } finally {
      defiler.mockRestore();
    }
  });
});

describe("ArticleDetails : article absent", () => {
  it("propose le retour au blog plutôt qu'un chargement sans fin", async () => {
    appelReseau.mockResolvedValueOnce(
      reponse(404, { detail: "Pas trouvé." }),
    );
    rendreLeDetail("/articles/999999");

    expect(await screen.findByText(INTROUVABLE)).toBeInTheDocument();
    // Un brouillon répond aussi 404 : « supprimé » seul serait faux.
    expect(screen.getByText(/il a été retiré ou supprimé\./)).toBeInTheDocument();
    expect(screen.queryByText(CHARGEMENT)).not.toBeInTheDocument();
    expect(premiereAlerte()).toBeEmptyDOMElement();
    // Relire ne changerait rien : l'article n'existe plus.
    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("link", RETOUR_AUX_ARTICLES));

    expect(screen.getByText("Liste des articles")).toBeInTheDocument();
  });

  it("ne demande rien à l'API quand l'identifiant n'est pas un nombre", async () => {
    rendreLeDetail("/articles/mine");

    expect(await screen.findByText(INTROUVABLE)).toBeInTheDocument();
    expect(appelReseau).not.toHaveBeenCalled();
  });
});

describe("ArticleDetails : refus de l'API", () => {
  it("signale un serveur injoignable plutôt qu'un chargement figé", async () => {
    appelReseau.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    rendreLeDetail();

    await waitFor(() =>
      expect(premiereAlerte()).toHaveTextContent(SERVEUR_INJOIGNABLE),
    );
    expect(screen.queryByText(CHARGEMENT)).not.toBeInTheDocument();
    expect(screen.queryByText(INTROUVABLE)).not.toBeInTheDocument();
  });

  it("annonce Article indisponible et propose de réessayer sur une panne du serveur", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockResolvedValueOnce(reponse(500)).mockReturnValueOnce(promesse);
    rendreLeDetail();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Article indisponible" }),
    ).toBeInTheDocument();
    expect(premiereAlerte()).toHaveTextContent(SERVICE_INDISPONIBLE);
    expect(screen.getByRole("link", RETOUR_AUX_ARTICLES)).toBeInTheDocument();
    expect(screen.queryByText(INTROUVABLE)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));

    expect(screen.getByText(CHARGEMENT)).toBeInTheDocument();
    // Le bouton est parti : le focus reste dans la page.
    expect(document.body).not.toHaveFocus();
    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument();
    livrer(reponseArticle(ARTICLE));

    expect(
      await screen.findByRole("heading", { level: 1, name: ARTICLE.title }),
    ).toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Article indisponible")).not.toBeInTheDocument();
    expect(premiereAlerte()).toBeEmptyDOMElement();
  });

  it("annonce la panne jusque dans l'onglet quand la relecture d'un article déjà lu échoue", async () => {
    const { promesse, livrer } = reponseDifferee();
    queryClient.setQueryData(cleArticle("1"), ARTICLE);
    appelReseau.mockResolvedValueOnce(reponse(500)).mockReturnValueOnce(promesse);
    rendreLeDetail("/articles/01");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Article indisponible" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Article indisponible · Weeb");
    expect(screen.queryByText(ARTICLE.title)).not.toBeInTheDocument();

    // L'article lu avant la panne reste en cache : l'attente doit quand même remplacer l'écran de panne.
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(screen.getByText(CHARGEMENT)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument();
    livrer(reponseArticle(ARTICLE));
    expect(
      await screen.findByRole("heading", { level: 1, name: ARTICLE.title }),
    ).toBeInTheDocument();
  });
});

describe("ArticleDetails : changement d'article en cours de route", () => {
  it("retire l'article affiché le temps de charger le suivant", async () => {
    const { promesse, livrer: livrerLeSecond } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponseArticle(ARTICLE))
      .mockReturnValueOnce(promesse);
    rendreLeDetail();
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("link", { name: "Article suivant" }));

    expect(screen.getByText(CHARGEMENT)).toBeInTheDocument();
    expect(screen.queryByText(ARTICLE.title)).not.toBeInTheDocument();

    livrerLeSecond(reponseArticle(ARTICLE_SUIVANT));

    expect(await screen.findByText(ARTICLE_SUIVANT.title)).toBeInTheDocument();
  });

  it("garde le dernier article demandé quand la réponse d'avant arrive après", async () => {
    const { promesse, livrer: livrerLePremier } = reponseDifferee();
    appelReseau
      .mockReturnValueOnce(promesse)
      .mockResolvedValueOnce(reponseArticle(ARTICLE_SUIVANT));
    rendreLeDetail();

    await userEvent.click(screen.getByRole("link", { name: "Article suivant" }));
    expect(await screen.findByText(ARTICLE_SUIVANT.title)).toBeInTheDocument();

    // Laisse la réponse périmée traverser ses `then` avant de conclure.
    await act(async () => {
      livrerLePremier(reponseArticle(ARTICLE));
    });

    expect(screen.getByText(ARTICLE_SUIVANT.content)).toBeInTheDocument();
    expect(screen.queryByText(ARTICLE.title)).not.toBeInTheDocument();
  });

  it("garde le dernier article demandé quand c'est un refus qui arrive après", async () => {
    const { promesse, livrer: livrerLePremier } = reponseDifferee();
    appelReseau
      .mockReturnValueOnce(promesse)
      .mockResolvedValueOnce(reponseArticle(ARTICLE_SUIVANT));
    rendreLeDetail();

    await userEvent.click(screen.getByRole("link", { name: "Article suivant" }));
    expect(await screen.findByText(ARTICLE_SUIVANT.title)).toBeInTheDocument();

    await act(async () => {
      livrerLePremier(reponse(404, { detail: "Pas trouvé." }));
    });

    expect(screen.getByText(ARTICLE_SUIVANT.content)).toBeInTheDocument();
    expect(screen.queryByText(INTROUVABLE)).not.toBeInTheDocument();
    expect(premiereAlerte()).toBeEmptyDOMElement();
  });

  it("garde l'article suivant quand un enregistrement arrive tard", async () => {
    const { promesse, livrer: livrerLEnregistrement } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponseArticle(ARTICLE_DE_L_AUTEUR))
      .mockReturnValueOnce(promesse)
      .mockResolvedValueOnce(reponseArticle(ARTICLE_SUIVANT));
    rendreLeDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Modifier" }));
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Enregistrer les modifications",
      }),
    );
    await userEvent.click(screen.getByRole("link", { name: "Article suivant" }));
    expect(await screen.findByText(ARTICLE_SUIVANT.title)).toBeInTheDocument();

    await act(async () => {
      livrerLEnregistrement(
        reponse(200, { ...ARTICLE_DE_L_AUTEUR, title: "Titre corrigé" }),
      );
    });

    expect(screen.getByText(ARTICLE_SUIVANT.title)).toBeInTheDocument();
    expect(screen.queryByText(CHARGEMENT)).not.toBeInTheDocument();
  });
});
