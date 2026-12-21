import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import { saveTokens } from "../../lib/tokens";
import { JETONS_VALIDES } from "../../test/jetons";
import { ARTICLE_DE_LISTE as ARTICLE } from "../../test/articles";
import {
  afficherLeBlog,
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
  rendreLeBlog,
} from "../../test/blog";
import {
  appelReseau,
  dernierAppel,
  reponse,
  reponseDifferee,
  reponsePage,
  SERVEUR_INJOIGNABLE,
  SERVICE_INDISPONIBLE,
} from "../../test/reseau";
import { alerte, rangerLeCasEtLeStockage } from "../../test/rendu";

beforeEach(preparerLeBlog);

afterEach(rangerLeCasEtLeStockage);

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
