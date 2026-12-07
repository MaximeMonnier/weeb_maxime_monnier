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
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ArticleDetails from "./ArticleDetails";
import { ARTICLE } from "../../test/articles";
import {
  appelCategories,
  appelCommentaires,
  appelReseau,
  couperLeReseau,
  dernierAppel,
  reponse,
  reponseDifferee,
  reponsePage,
  repondreSelonLAdresse,
  retablirLeReseau,
} from "../../test/reseau";
import { simulerLesDialogues } from "../../test/modale";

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
const SERVEUR_INJOIGNABLE =
  "Le serveur est injoignable. Vérifiez votre connexion, puis réessayez.";
const SERVICE_INDISPONIBLE =
  "Le service est momentanément indisponible. Réessayez dans un instant.";

const RETOUR_AUX_ARTICLES = { name: "Retour aux articles" };

// La première : la liste des commentaires, plus bas, a la sienne.
const alerte = () => screen.getAllByRole("alert")[0];

function rendreLeDetail(chemin = "/articles/1") {
  render(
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
  appelCategories.mockReset();
  appelCategories.mockResolvedValue(reponse(200, []));
  repondreSelonLAdresse();
  appelReseau.mockResolvedValue(reponseArticle(ARTICLE));
});

afterEach(() => {
  cleanup();
  retablirLeReseau();
});

describe("ArticleDetails — article reçu", () => {
  it("affiche le titre, l'auteur et le texte", async () => {
    rendreLeDetail();

    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();
    expect(screen.getByText(ARTICLE.content)).toBeInTheDocument();
    expect(
      screen.getByText(ARTICLE.author, { exact: false }),
    ).toBeInTheDocument();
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

  it("écrit la date en français", async () => {
    rendreLeDetail();

    // En dur : recalculée par le même toLocaleDateString, l'attente recopierait le code testé.
    expect(
      await screen.findByText("01/09/2026", { exact: false }),
    ).toBeInTheDocument();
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

  it("annonce le chargement tant que la réponse n'est pas arrivée", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValueOnce(promesse);
    rendreLeDetail();

    expect(screen.getByText(CHARGEMENT)).toBeInTheDocument();

    livrer(reponseArticle(ARTICLE));

    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();
  });
});

describe("ArticleDetails — article absent", () => {
  it("propose le retour au blog plutôt qu'un chargement sans fin", async () => {
    appelReseau.mockResolvedValueOnce(
      reponse(404, { detail: "Pas trouvé." }),
    );
    rendreLeDetail("/articles/999999");

    expect(await screen.findByText(INTROUVABLE)).toBeInTheDocument();
    expect(screen.queryByText(CHARGEMENT)).not.toBeInTheDocument();
    expect(alerte()).toBeEmptyDOMElement();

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

  it("distingue la panne du serveur de l'article supprimé", async () => {
    appelReseau.mockResolvedValueOnce(reponse(500));
    rendreLeDetail();

    await waitFor(() =>
      expect(alerte()).toHaveTextContent(SERVICE_INDISPONIBLE),
    );
    expect(screen.getByRole("link", RETOUR_AUX_ARTICLES)).toBeInTheDocument();
    expect(screen.queryByText(INTROUVABLE)).not.toBeInTheDocument();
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
    const commentaire = {
      id: 5,
      content: "Un avis.",
      author: "Marie Curie",
      created_at: "2026-09-02T10:00:00Z",
    };
    appelCommentaires.mockResolvedValue(
      reponsePage([commentaire]),
    );
    const masquer = { name: /Masquer le commentaire/ };

    rendreLeDetail();
    await screen.findByText(commentaire.content);
    expect(screen.queryByRole("button", masquer)).not.toBeInTheDocument();

    cleanup();
    appelReseau.mockResolvedValue(reponseArticle(ARTICLE_DE_L_AUTEUR));
    rendreLeDetail();

    expect(await screen.findByRole("button", masquer)).toBeInTheDocument();
  });

  it("ne lit pas les catégories tant que l'auteur ne modifie pas", async () => {
    appelReseau.mockResolvedValueOnce(reponseArticle(ARTICLE_DE_L_AUTEUR));
    rendreLeDetail();

    await screen.findByRole("button", BOUTON_MODIFIER);

    expect(appelCategories).not.toHaveBeenCalled();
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

  it("coche dans la fenêtre de modification les catégories de l'article", async () => {
    const DESIGN = { name: "Design", slug: "design" };
    const CODE = { name: "Code", slug: "code" };
    appelCategories.mockResolvedValue(reponse(200, [DESIGN, CODE]));
    appelReseau.mockResolvedValueOnce(
      reponseArticle({ ...ARTICLE_DE_L_AUTEUR, categories: [CODE] }),
    );
    rendreLeDetail();

    await userEvent.click(await screen.findByRole("button", BOUTON_MODIFIER));

    const groupe = within(
      await screen.findByRole("group", { name: "Catégories" }),
    );
    expect(groupe.getByLabelText(DESIGN.name)).not.toBeChecked();
    expect(groupe.getByLabelText(CODE.name)).toBeChecked();
  });

  it("garde la fenêtre ouverte tant que l'enregistrement est en cours", async () => {
    const enregistre = { ...ARTICLE_DE_L_AUTEUR, title: "Titre corrigé" };
    const { promesse, livrer } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponseArticle(ARTICLE_DE_L_AUTEUR))
      .mockReturnValueOnce(promesse);
    rendreLeDetail();

    await userEvent.click(await screen.findByRole("button", BOUTON_MODIFIER));
    const fenetre = within(screen.getByRole("dialog"));
    await userEvent.click(
      fenetre.getByRole("button", { name: "Enregistrer les modifications" }),
    );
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

  it("garde ouverte la fenêtre rouverte quand l'envoi d'avant une fermeture forcée aboutit", async () => {
    const enregistre = {
      ...ARTICLE_DE_L_AUTEUR,
      title: "Titre corrigé",
      updated_at: "2026-09-02T10:00:00Z",
    };
    const { promesse, livrer } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponseArticle(ARTICLE_DE_L_AUTEUR))
      .mockReturnValueOnce(promesse);
    rendreLeDetail();

    await userEvent.click(await screen.findByRole("button", BOUTON_MODIFIER));
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Enregistrer les modifications",
      }),
    );
    // Le second Échap de Chrome, qui passe outre le refus de `cancel`.
    const fenetre = screen.getByRole("dialog") as HTMLDialogElement;
    act(() => fenetre.close());
    await userEvent.click(screen.getByRole("button", BOUTON_MODIFIER));

    livrer(reponse(200, enregistre));

    expect(
      await screen.findByRole("heading", { level: 1, name: enregistre.title }),
    ).toBeInTheDocument();
    // Rouverte sur l'ancien texte, elle effacerait l'enregistrement au suivant.
    expect(
      within(screen.getByRole("dialog")).getByLabelText("Titre de l'article"),
    ).toHaveValue(enregistre.title);
  });
});

describe("ArticleDetails — suppression par l'auteur", () => {
  const ARTICLE_DE_L_AUTEUR = { ...ARTICLE, is_author: true };
  const SUPPRIMER = { name: "Supprimer" };

  // Page et fenêtre ont un bouton du même nom : chercher dans la fenêtre.
  async function ouvrirLaConfirmation() {
    appelReseau.mockResolvedValueOnce(reponseArticle(ARTICLE_DE_L_AUTEUR));
    rendreLeDetail();
    await userEvent.click(await screen.findByRole("button", SUPPRIMER));
    return within(screen.getByRole("dialog", { name: "Supprimer l'article" }));
  }

  it("ferme la confirmation sans rien envoyer à l'annulation", async () => {
    const fenetre = await ouvrirLaConfirmation();

    await userEvent.click(fenetre.getByRole("button", { name: "Annuler" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledTimes(1);
  });

  it("supprime l'article puis mène au blog", async () => {
    const fenetre = await ouvrirLaConfirmation();
    appelReseau.mockResolvedValueOnce(reponse(204));

    await userEvent.click(fenetre.getByRole("button", SUPPRIMER));

    expect(await screen.findByText("Liste des articles")).toBeInTheDocument();
    const { url, options } = dernierAppel();
    expect(url).toBe(`${import.meta.env.VITE_API_URL}/articles/1/`);
    expect(options.method).toBe("DELETE");
  });

  it("verrouille la confirmation tant que la suppression est en cours", async () => {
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
});
