import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import { saveTokens } from "../../lib/tokens";
import { JETONS_VALIDES, jetonFactice } from "../../test/jetons";
import { ARTICLE_DE_LISTE as ARTICLE } from "../../test/articles";
import {
  afficherLeBlog,
  ARTICLE_PUBLIE,
  BOUTON_DE_CREATION,
  CATEGORIES,
  LIEN_DE_CONNEXION,
  preparerLeBlog,
  publierUnArticle,
  rendreLeBlog,
} from "../../test/blog";
import {
  appelCategories,
  appelReseau,
  reponse,
  reponseDifferee,
  reponsePage,
  SERVICE_INDISPONIBLE,
} from "../../test/reseau";
import { rangerLeCasEtLeStockage } from "../../test/rendu";

beforeEach(preparerLeBlog);

afterEach(rangerLeCasEtLeStockage);

describe("Blog : création d'article", () => {
  it("propose au visiteur de se connecter plutôt que d'écrire", async () => {
    await afficherLeBlog();

    expect(
      screen.queryByRole("button", BOUTON_DE_CREATION),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("link", LIEN_DE_CONNEXION));

    // La connexion doit pouvoir ramener ici.
    expect(screen.getByText("Retour vers /blog")).toBeInTheDocument();
  });

  it("donne au formulaire de création les catégories déjà lues pour la barre", async () => {
    saveTokens(JETONS_VALIDES);
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));

    const groupe = within(screen.getByRole("group", { name: "Catégories" }));
    expect(groupe.getAllByRole("checkbox")).toHaveLength(CATEGORIES.length);
    expect(groupe.getByLabelText("Design")).not.toBeChecked();
    expect(appelCategories).toHaveBeenCalledTimes(1);
  });

  it("annonce l'article publié par son lien, même sous un filtre", async () => {
    // Sous un filtre, la liste rechargée ne le contient pas : seul le message le montre.
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockResolvedValueOnce(reponse(201, ARTICLE_PUBLIE))
      .mockResolvedValueOnce(reponsePage([ARTICLE]));
    saveTokens(JETONS_VALIDES);
    rendreLeBlog("/blog?category=design");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", LIEN_DE_CONNEXION),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    const fenetre = document.querySelector("dialog");
    expect(fenetre).toHaveAttribute("open");

    await publierUnArticle();

    // La liste a sa propre zone `status` : celle-ci se désigne par son texte.
    const annonce = await screen.findByText("Article publié :", { exact: false });
    expect(annonce).toHaveAttribute("role", "status");
    expect(
      within(annonce).getByRole("link", { name: ARTICLE_PUBLIE.title }),
    ).toHaveAttribute("href", `/articles/${ARTICLE_PUBLIE.id}`);
    expect(fenetre).not.toHaveAttribute("open");
    expect(appelReseau).toHaveBeenCalledTimes(3);
  });

  it("un brouillon enregistré renvoie vers Mes articles, sans recharger la liste publique", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockResolvedValueOnce(reponse(201, { ...ARTICLE_PUBLIE, status: "draft" }));
    saveTokens(JETONS_VALIDES);
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await userEvent.click(screen.getByLabelText("Enregistrer comme brouillon"));

    await publierUnArticle("Enregistrer le brouillon");

    expect(await screen.findByText(/Brouillon enregistré/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mes articles" })).toHaveAttribute(
      "href",
      "/mes-articles",
    );
    expect(document.querySelector("dialog")).not.toHaveAttribute("open");
    expect(appelReseau).toHaveBeenCalledTimes(2);

    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));

    // Aucune zone `status` n'annonce plus rien : celle de la liste et celle du message.
    for (const zone of screen.getAllByRole("status")) {
      expect(zone).toBeEmptyDOMElement();
    }
  });
});

describe("Blog : fenêtre de création rouverte", () => {
  it("le refus disparaît à la réouverture", async () => {
    saveTokens(JETONS_VALIDES);
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await userEvent.type(screen.getByLabelText("Titre de l'article"), "   ");
    await userEvent.type(
      screen.getByLabelText("Contenu de l'article"),
      "Un contenu assez long pour être publié.",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Publier l'article" }),
    );
    expect(screen.getByText("Le titre est requis")).toBeInTheDocument();

    await userEvent.click(screen.getByText("✕"));
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));

    expect(screen.queryByText("Le titre est requis")).not.toBeInTheDocument();
    // Seul le refus part : le texte saisi reste, pour qui doit le copier.
    expect(screen.getByLabelText("Contenu de l'article")).toHaveValue(
      "Un contenu assez long pour être publié.",
    );
  });
});

describe("Blog : autre membre dans le même navigateur", () => {
  it("vide le brouillon en cours quand un autre membre se connecte", async () => {
    saveTokens(JETONS_VALIDES);
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await userEvent.type(screen.getByLabelText("Contenu de l'article"), "Texte en cours");
    const autre = jetonFactice({ membre: "2" });

    act(() => saveTokens({ access: autre, refresh: autre }));

    expect(screen.getByLabelText("Contenu de l'article")).toHaveValue("");
  });

  it("ne ferme ni n'annonce rien au membre suivant quand la création du précédent aboutit", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockReturnValueOnce(promesse);
    saveTokens(JETONS_VALIDES);
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await publierUnArticle();
    const autre = jetonFactice({ membre: "2" });
    act(() => saveTokens({ access: autre, refresh: autre }));

    await act(async () => livrer(reponse(201, ARTICLE_PUBLIE)));

    expect(document.querySelector("dialog")).toHaveAttribute("open");
    expect(screen.queryByText("Article publié :", { exact: false })).not.toBeInTheDocument();
  });

  it("retire l'annonce de l'article du membre précédent", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockResolvedValueOnce(reponse(201, ARTICLE_PUBLIE));
    saveTokens(JETONS_VALIDES);
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await publierUnArticle();
    await screen.findByText("Article publié :", { exact: false });
    const autre = jetonFactice({ membre: "2" });

    act(() => saveTokens({ access: autre, refresh: autre }));

    expect(screen.queryByText("Article publié :", { exact: false })).not.toBeInTheDocument();
  });
});

describe("Blog : message d'ensemble de la fenêtre rouverte", () => {
  it("refuse la fenêtre fermée avant la réponse de l'envoi", async () => {
    const { promesse, livrer: livrerLaReponse } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockReturnValueOnce(promesse);
    saveTokens(JETONS_VALIDES);
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    const fenetre = document.querySelector("dialog");
    await publierUnArticle();

    await userEvent.click(screen.getByText("✕"));

    expect(fenetre).toHaveAttribute("open");

    livrerLaReponse(reponse(500));

    expect(await screen.findByText(SERVICE_INDISPONIBLE)).toBeInTheDocument();
    expect(fenetre).toHaveAttribute("open");
  });

  it("le refus arrivé après une fermeture forcée disparaît à la réouverture", async () => {
    const { promesse, livrer: livrerLaReponse } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockReturnValueOnce(promesse);
    saveTokens(JETONS_VALIDES);
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await publierUnArticle();

    // Le second Échap de Chrome, qui passe outre le refus de `cancel`.
    act(() => document.querySelector("dialog")?.close());
    livrerLaReponse(reponse(500));
    expect(await screen.findByText(SERVICE_INDISPONIBLE)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));

    expect(screen.queryByText(SERVICE_INDISPONIBLE)).not.toBeInTheDocument();
  });
});
