import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ArticleDetails from "./ArticleDetails";
import MainLayout from "../../layouts/MainLayout";
import { ARTICLE } from "../../test/articles";
import { commentaire } from "../../test/commentaires";
import {
  appelCommentaires,
  appelReseau,
  couperLeReseau,
  reponse,
  reponseDifferee,
  reponsePage,
  repondreSelonLAdresse,
  retablirLeReseau,
  SERVEUR_INJOIGNABLE,
  SERVICE_INDISPONIBLE,
} from "../../test/reseau";
import { simulerLesDialogues } from "../../test/modale";
import { rendre } from "../../test/rendu";
import { cleArticle, queryClient } from "../../lib/queryClient";

const ARTICLE_SUIVANT = {
  ...ARTICLE,
  id: 2,
  title: "Deuxième article",
  content: "Un autre texte.",
};

function reponseArticle(article: typeof ARTICLE) {
  return reponse(200, article);
}

const CHARGEMENT = "Chargement…";
const INTROUVABLE = "Article introuvable";

const RETOUR_AUX_ARTICLES = { name: "Retour aux articles" };

// La première : la liste des commentaires, plus bas, a la sienne.
const alerte = () => screen.getAllByRole("alert")[0];

function rendreLeDetail(chemin = "/articles/1") {
  rendre(
    <MemoryRouter initialEntries={[chemin]}>
      <Link to={`/articles/${ARTICLE_SUIVANT.id}`}>Article suivant</Link>
      <Routes>
        <Route path="/articles/:id" element={<ArticleDetails />} />
        <Route path="/blog" element={<p>Liste des articles</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  simulerLesDialogues();
  couperLeReseau();
  repondreSelonLAdresse();
  appelReseau.mockResolvedValue(reponseArticle(ARTICLE));
});

afterEach(() => {
  cleanup();
  retablirLeReseau();
});

describe("ArticleDetails — article reçu", () => {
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
    expect(alerte()).toBeEmptyDOMElement();
    // L'adresse entière : sans barre finale, la production répond 301.
    expect(appelReseau).toHaveBeenCalledWith(
      `${import.meta.env.VITE_API_URL}/articles/1/`,
      expect.anything(),
    );
  });

  it("affiche les catégories de l'article", async () => {
    appelReseau.mockResolvedValueOnce(
      reponseArticle({
        ...ARTICLE,
        categories: [
          { name: "Actualités", slug: "actualites" },
          { name: "Tutoriels", slug: "tutoriels" },
        ],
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
        ...ARTICLE,
        is_author: true,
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

describe("ArticleDetails — article absent", () => {
  it("propose le retour au blog plutôt qu'un chargement sans fin", async () => {
    appelReseau.mockResolvedValueOnce(
      reponse(404, { detail: "Pas trouvé." }),
    );
    rendreLeDetail("/articles/999999");

    expect(await screen.findByText(INTROUVABLE)).toBeInTheDocument();
    // Un brouillon répond aussi 404 : « supprimé » seul serait faux.
    expect(screen.getByText(/il a été retiré ou supprimé\./)).toBeInTheDocument();
    expect(screen.queryByText(CHARGEMENT)).not.toBeInTheDocument();
    expect(alerte()).toBeEmptyDOMElement();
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

describe("ArticleDetails — refus de l'API", () => {
  it("signale un serveur injoignable plutôt qu'un chargement figé", async () => {
    appelReseau.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    rendreLeDetail();

    await waitFor(() =>
      expect(alerte()).toHaveTextContent(SERVEUR_INJOIGNABLE),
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
    expect(alerte()).toHaveTextContent(SERVICE_INDISPONIBLE);
    expect(screen.getByRole("link", RETOUR_AUX_ARTICLES)).toBeInTheDocument();
    expect(screen.queryByText(INTROUVABLE)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));

    expect(screen.getByText(CHARGEMENT)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument();
    livrer(reponseArticle(ARTICLE));

    expect(
      await screen.findByRole("heading", { level: 1, name: ARTICLE.title }),
    ).toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Article indisponible")).not.toBeInTheDocument();
    expect(alerte()).toBeEmptyDOMElement();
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

describe("ArticleDetails — changement d'article en cours de route", () => {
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
    expect(alerte()).toBeEmptyDOMElement();
  });

  it("garde l'article suivant quand un enregistrement arrive tard", async () => {
    const { promesse, livrer: livrerLEnregistrement } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponseArticle({ ...ARTICLE, is_author: true }))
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
        reponse(200, { ...ARTICLE, is_author: true, title: "Titre corrigé" }),
      );
    });

    expect(screen.getByText(ARTICLE_SUIVANT.title)).toBeInTheDocument();
    expect(screen.queryByText(CHARGEMENT)).not.toBeInTheDocument();
  });
});

describe("ArticleDetails — modification par l'auteur", () => {
  const ARTICLE_DE_L_AUTEUR = { ...ARTICLE, is_author: true };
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
