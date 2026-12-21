import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import { saveTokens } from "../../lib/tokens";
import { JETONS_VALIDES } from "../../test/jetons";
import { ARTICLE_DE_LISTE as ARTICLE } from "../../test/articles";
import {
  adresse,
  afficherLeBlog,
  alerte,
  ARTICLE_PLUS_ANCIEN,
  ARTICLE_PUBLIE,
  BOUTON_DE_CREATION,
  BOUTON_PAGE_SUIVANTE,
  LIEN_DE_CONNEXION,
  LISTE_VIDE,
  PAGE_2,
  parametres,
  preparerLeBlog,
  publierUnArticle,
  rangerLeBlog,
  rendreLeBlog,
} from "../../test/blog";
import {
  appelCategories,
  appelReseau,
  dernierAppel,
  reponse,
  reponseDifferee,
  reponsePage,
  SERVEUR_INJOIGNABLE,
  SERVICE_INDISPONIBLE,
} from "../../test/reseau";

beforeEach(preparerLeBlog);

afterEach(rangerLeBlog);

describe("Blog — pages suivantes", () => {
  it("ne propose rien de plus quand la liste tient en une page", async () => {
    await afficherLeBlog();

    expect(
      screen.queryByRole("button", BOUTON_PAGE_SUIVANTE),
    ).not.toBeInTheDocument();
  });

  it("ajoute la page suivante sous la première", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE], PAGE_2))
      .mockReturnValueOnce(promesse);
    await afficherLeBlog();

    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));
    expect(screen.getByRole("button", BOUTON_PAGE_SUIVANTE)).toBeDisabled();
    livrer(reponsePage([ARTICLE_PLUS_ANCIEN]));

    expect(
      await screen.findByText(ARTICLE_PLUS_ANCIEN.title),
    ).toBeInTheDocument();
    // `next` est absolue : la suivre doublerait le préfixe de l'API.
    expect(appelReseau).toHaveBeenLastCalledWith(
      `${import.meta.env.VITE_API_URL}/articles/?page=2`,
      expect.anything(),
    );
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual([ARTICLE.title, ARTICLE_PLUS_ANCIEN.title]);
    expect(
      screen.queryByRole("button", BOUTON_PAGE_SUIVANTE),
    ).not.toBeInTheDocument();
  });
});

describe("Blog — retour arrière", () => {
  const reculer = () =>
    userEvent.click(screen.getByRole("button", { name: "Page précédente" }));

  it("rend la liste telle quelle au retour arrière, pages suivantes comprises", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE], PAGE_2))
      .mockResolvedValueOnce(reponsePage([ARTICLE_PLUS_ANCIEN]));
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));
    await screen.findByText(ARTICLE_PLUS_ANCIEN.title);
    await userEvent.click(screen.getByRole("link", LIEN_DE_CONNEXION));
    expect(screen.queryByText(ARTICLE.title)).not.toBeInTheDocument();

    await reculer();

    // Sans attente : le navigateur replace l'écran dès ce rendu.
    expect(screen.getByText(ARTICLE.title)).toBeInTheDocument();
    expect(screen.getByText(ARTICLE_PLUS_ANCIEN.title)).toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledTimes(2);
  });

  it("recharge la liste affichée quand le filtre a changé pendant l'envoi", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockReturnValueOnce(promesse);
    saveTokens(JETONS_VALIDES);
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await publierUnArticle();
    await userEvent.click(screen.getByRole("link", { name: "Autre adresse" }));
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    await act(async () => livrer(reponse(201, ARTICLE_PUBLIE)));

    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(4));
    expect(parametres(dernierAppel().url).get("q")).toBe("autre");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    // La liste d'avant l'envoi n'a pas l'article publié : elle est relue.
    await reculer();
    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(5));
    expect(parametres(dernierAppel().url).get("q")).toBeNull();
  });
});

describe("Blog — recherche", () => {
  const CHAMP_DE_RECHERCHE = "Rechercher un article";
  const BOUTON_DE_RECHERCHE = { name: "Rechercher" };

  it("la recherche validée interroge l'API et s'inscrit dans l'adresse", async () => {
    await afficherLeBlog();

    const champ = screen.getByLabelText(CHAMP_DE_RECHERCHE);
    // Entrée valide, les espaces de bord partent, et le focus reste dans le champ.
    await userEvent.type(champ, "  formulaires {Enter}");

    await waitFor(() =>
      expect(parametres(dernierAppel().url).get("q")).toBe("formulaires"),
    );
    expect(adresse()).toHaveTextContent("/blog?q=formulaires");
    expect(champ).toHaveFocus();
  });

  it("la même recherche n'ajoute pas d'entrée d'historique", async () => {
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("link", { name: "Autre adresse" }));
    await waitFor(() =>
      expect(screen.getByLabelText(CHAMP_DE_RECHERCHE)).toHaveValue("autre"),
    );

    await userEvent.type(screen.getByLabelText(CHAMP_DE_RECHERCHE), "{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Page précédente" }));

    // Une entrée de trop ramènerait à la même recherche au lieu du blog entier.
    expect(adresse()).toHaveTextContent(/^\/blog$/);
  });

  it("une adresse avec q ouvre la page déjà filtrée", async () => {
    rendreLeBlog("/blog?q=mode%20sombre");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    expect(parametres(appelReseau.mock.calls[0][0]).get("q")).toBe(
      "mode sombre",
    );
    expect(screen.getByLabelText(CHAMP_DE_RECHERCHE)).toHaveValue("mode sombre");

    // Le retour arrière change l'adresse sans toucher au champ : il doit la suivre.
    await userEvent.click(screen.getByRole("link", { name: "Autre adresse" }));

    await waitFor(() =>
      expect(screen.getByLabelText(CHAMP_DE_RECHERCHE)).toHaveValue("autre"),
    );
  });

  it("se connecter depuis une recherche y ramène", async () => {
    rendreLeBlog("/blog?q=formulaires");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("link", LIEN_DE_CONNEXION));

    expect(
      screen.getByText("Retour vers /blog?q=formulaires"),
    ).toBeInTheDocument();
  });

  it("une adresse au q réduit à rien par l'API rend la liste complète", async () => {
    rendreLeBlog("/blog?q=%00%20");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    expect(parametres(appelReseau.mock.calls[0][0]).has("q")).toBe(false);
    expect(screen.getByLabelText(CHAMP_DE_RECHERCHE)).toHaveValue("");
  });

  it("une recherche sans résultat le dit", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockResolvedValueOnce(reponsePage([]));
    await afficherLeBlog();

    await userEvent.type(screen.getByLabelText(CHAMP_DE_RECHERCHE), "zzz");
    await userEvent.click(screen.getByRole("button", BOUTON_DE_RECHERCHE));

    expect(
      await screen.findByText("Aucun article ne correspond à « zzz »."),
    ).toBeInTheDocument();
    expect(screen.queryByText(LISTE_VIDE)).not.toBeInTheDocument();
  });

  it("un champ vidé rend la liste complète", async () => {
    rendreLeBlog("/blog?q=x");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText(CHAMP_DE_RECHERCHE));
    await userEvent.click(screen.getByRole("button", BOUTON_DE_RECHERCHE));

    await waitFor(() =>
      expect(parametres(dernierAppel().url).has("q")).toBe(false),
    );
    expect(adresse()).toHaveTextContent(/^\/blog$/);
  });
});

describe("Blog — catégories", () => {
  const puce = (nom: string) => screen.findByRole("link", { name: nom });

  it("filtre par catégorie depuis la barre", async () => {
    await afficherLeBlog();

    await userEvent.click(await puce("Design"));

    const barre = screen.getByRole("navigation", { name: "Catégories" });
    expect(within(barre).getAllByRole("link")).toHaveLength(3);
    await waitFor(() =>
      expect(parametres(dernierAppel().url).get("category")).toBe("design"),
    );
    expect(adresse()).toHaveTextContent("/blog?category=design");
    expect(screen.getByRole("link", { name: "Design" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("link", { name: "Code" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("ouvre directement une catégorie", async () => {
    rendreLeBlog("/blog?category=design");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    expect(parametres(appelReseau.mock.calls[0][0]).get("category")).toBe(
      "design",
    );
    expect(await puce("Design")).toHaveAttribute("aria-current", "true");
  });

  it("combine catégorie et recherche", async () => {
    rendreLeBlog("/blog?q=formulaires");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    await userEvent.click(await puce("Code"));

    await waitFor(() =>
      expect(parametres(dernierAppel().url).get("category")).toBe("code"),
    );
    expect(parametres(dernierAppel().url).get("q")).toBe("formulaires");
    expect(adresse()).toHaveTextContent("/blog?category=code&q=formulaires");

    // La recherche suivante garde la catégorie.
    const champ = screen.getByLabelText("Rechercher un article");
    await userEvent.clear(champ);
    await userEvent.type(champ, "mode{Enter}");

    await waitFor(() =>
      expect(parametres(dernierAppel().url).get("q")).toBe("mode"),
    );
    expect(parametres(dernierAppel().url).get("category")).toBe("code");
  });

  it("retire le filtre de catégorie par Toutes, en gardant la recherche", async () => {
    rendreLeBlog("/blog?category=design&q=formulaires");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    await userEvent.click(await puce("Toutes"));

    await waitFor(() =>
      expect(parametres(dernierAppel().url).has("category")).toBe(false),
    );
    expect(parametres(dernierAppel().url).get("q")).toBe("formulaires");
    expect(adresse()).toHaveTextContent("/blog?q=formulaires");
    expect(screen.getByRole("link", { name: "Toutes" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("une catégorie sans article le dit", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockResolvedValueOnce(reponsePage([]));
    await afficherLeBlog();

    await userEvent.click(await puce("Design"));

    expect(
      await screen.findByText("Aucun article dans la catégorie « Design »."),
    ).toBeInTheDocument();
    expect(screen.queryByText(LISTE_VIDE)).not.toBeInTheDocument();
  });

  it("nomme la catégorie inconnue dans le message vide", async () => {
    appelReseau.mockResolvedValueOnce(reponsePage([]));
    rendreLeBlog("/blog?category=ancien-slug");

    expect(
      await screen.findByText("Aucun article dans la catégorie « ancien-slug »."),
    ).toBeInTheDocument();
  });

  it("une catégorie blanche dans l'adresse rend la liste complète", async () => {
    rendreLeBlog("/blog?category=%20");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    expect(parametres(appelReseau.mock.calls[0][0]).has("category")).toBe(false);
    expect(await puce("Toutes")).toHaveAttribute("aria-current", "true");
  });

  it("garde la liste sans catégories lisibles", async () => {
    appelCategories.mockResolvedValue(reponse(500));
    await afficherLeBlog();
    await act(async () => {});

    expect(
      screen.queryByRole("link", { name: "Toutes" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "Catégories" }),
    ).not.toBeInTheDocument();
    expect(alerte()).toBeEmptyDOMElement();
  });
});

describe("Blog — titre de la page", () => {
  it("pose un seul titre de niveau 1", async () => {
    await afficherLeBlog();

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });
});

describe("Blog — premier chargement", () => {
  it("montre le chargement sans message de liste vide, puis la liste vide", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValueOnce(promesse);
    rendreLeBlog();

    expect(screen.getByText("Chargement…")).toBeInTheDocument();
    expect(screen.queryByText(LISTE_VIDE)).not.toBeInTheDocument();

    livrer(reponsePage([]));

    expect(await screen.findByText(LISTE_VIDE)).toBeInTheDocument();
    expect(screen.queryByText("Chargement…")).not.toBeInTheDocument();
    expect(alerte()).toBeEmptyDOMElement();
  });

  it("signale un serveur injoignable plutôt qu'un blog vide", async () => {
    appelReseau.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    rendreLeBlog();

    await waitFor(() =>
      expect(alerte()).toHaveTextContent(SERVEUR_INJOIGNABLE),
    );
    expect(screen.queryByText(LISTE_VIDE)).not.toBeInTheDocument();
  });

  it("signale une panne du serveur plutôt qu'un blog vide", async () => {
    appelReseau.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => {
        throw new SyntaxError("Unexpected token '<'");
      },
    });
    rendreLeBlog();

    await waitFor(() =>
      expect(alerte()).toHaveTextContent(SERVICE_INDISPONIBLE),
    );
    expect(screen.queryByText(LISTE_VIDE)).not.toBeInTheDocument();
  });

  it("signale un 404, qu'aucune suppression n'explique sur la première page", async () => {
    appelReseau.mockResolvedValueOnce(
      reponse(404, { detail: "Introuvable." }),
    );
    rendreLeBlog();

    await waitFor(() =>
      expect(alerte()).toHaveTextContent("Ce contenu n'est plus disponible."),
    );
  });
});
