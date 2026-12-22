import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import FormArticle from "./FormArticle";
import type { Article } from "../../../types/article";
import { cleDeListe, queryClient } from "../../../lib/queryClient";
import { ARTICLE } from "../../../test/articles";
import {
  ACTUALITES,
  apercu,
  boutonRetirer,
  caseBrouillon,
  caseCategorie,
  CATEGORIES,
  champContenu,
  champImage,
  champTitre,
  CONTENU,
  PHOTO,
  preparerLeFormulaire,
  TITRE,
  TUTORIELS,
  utilisateur,
} from "../../../test/formArticle";
import {
  appelReseau,
  champsMultipart,
  dernierAppel,
  reponse,
  requeteEnvoyee,
} from "../../../test/reseau";
import { alerte, rangerLeCasEtLeStockage } from "../../../test/rendu";

beforeEach(preparerLeFormulaire);
afterEach(rangerLeCasEtLeStockage);

describe("FormArticle : modification d'un article", () => {
  function afficherEdition(article: Article = ARTICLE, categories = CATEGORIES) {
    const onUpdated = vi.fn();
    render(
      <FormArticle
        article={article}
        categories={categories}
        onUpdated={onUpdated}
      />,
    );
    return onUpdated;
  }

  async function remplacerEtEnregistrer(titre: string, contenu: string) {
    await userEvent.clear(champTitre());
    await userEvent.type(champTitre(), titre);
    await userEvent.clear(champContenu());
    await userEvent.type(champContenu(), contenu);
    await userEvent.click(
      screen.getByRole("button", { name: "Enregistrer les modifications" }),
    );
  }

  it("n'envoie que le titre quand lui seul change", async () => {
    appelReseau.mockResolvedValue(reponse(200, ARTICLE));
    afficherEdition();

    await userEvent.clear(champTitre());
    await userEvent.type(champTitre(), TITRE);
    await userEvent.click(
      screen.getByRole("button", { name: "Enregistrer les modifications" }),
    );

    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(1));
    expect(requeteEnvoyee().corps).toEqual({ title: TITRE });
  });

  it("envoie le titre et le contenu modifiés en PATCH vers l'article", async () => {
    const enregistre = { ...ARTICLE, title: TITRE, content: CONTENU };
    appelReseau.mockResolvedValue(reponse(200, enregistre));
    const onUpdated = afficherEdition();

    await remplacerEtEnregistrer(TITRE, CONTENU);

    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(enregistre));
    expect(requeteEnvoyee()).toEqual({
      url: expect.stringMatching(/\/articles\/1\/$/),
      methode: "PATCH",
      corps: { title: TITRE, content: CONTENU },
    });
  });

  it("oublie les listes lues, que le retour arrière relit pour montrer le nouveau titre", async () => {
    appelReseau.mockResolvedValue(reponse(200, ARTICLE));
    queryClient.setQueryData(cleDeListe("/articles/", "a"), { pages: [], pageParams: [] });
    afficherEdition();

    await remplacerEtEnregistrer(TITRE, CONTENU);

    await waitFor(() =>
      expect(queryClient.getQueryData(cleDeListe("/articles/", "a"))).toBeUndefined(),
    );
  });

  it("l'édition d'un brouillon coche la case, la décocher publie", async () => {
    const brouillon = { ...ARTICLE, status: "draft" as const, published_at: null };
    appelReseau.mockResolvedValue(reponse(200, { ...brouillon, status: "published" }));
    const onUpdated = afficherEdition(brouillon);

    expect(caseBrouillon()).toBeChecked();
    // En modification, la case cochée ne change pas le nom du bouton.
    expect(
      screen.getByRole("button", { name: "Enregistrer les modifications" }),
    ).toBeInTheDocument();
    await userEvent.click(caseBrouillon());
    await userEvent.click(
      screen.getByRole("button", { name: "Enregistrer les modifications" }),
    );

    await waitFor(() => expect(onUpdated).toHaveBeenCalledTimes(1));
    expect(requeteEnvoyee().corps).toMatchObject({ status: "published" });
  });

  it("coche en modification les catégories de l'article et les renvoie", async () => {
    const classe = { ...ARTICLE, categories: [TUTORIELS] };
    appelReseau.mockResolvedValue(reponse(200, classe));
    const onUpdated = afficherEdition(classe);

    expect(caseCategorie(ACTUALITES.name)).not.toBeChecked();
    expect(caseCategorie(TUTORIELS.name)).toBeChecked();
    await userEvent.click(caseCategorie(ACTUALITES.name));
    await userEvent.click(
      screen.getByRole("button", { name: "Enregistrer les modifications" }),
    );

    await waitFor(() => expect(onUpdated).toHaveBeenCalledTimes(1));
    expect(requeteEnvoyee().corps).toMatchObject({
      category_slugs: [ACTUALITES.slug, TUTORIELS.slug],
    });
  });

  it.each([
    ["retire de l'envoi une catégorie disparue de la liste", [ACTUALITES], [ACTUALITES.slug]],
    ["n'envoie aucun classement quand la liste n'a pas pu être lue", [], undefined],
  ])("%s", async (_cas, liste, slugsAttendus) => {
    const classe = { ...ARTICLE, categories: [TUTORIELS] };
    appelReseau.mockResolvedValue(reponse(200, classe));
    const onUpdated = afficherEdition(classe, liste);

    for (const { name } of liste) await userEvent.click(caseCategorie(name));
    await userEvent.click(
      screen.getByRole("button", { name: "Enregistrer les modifications" }),
    );

    await waitFor(() => expect(onUpdated).toHaveBeenCalledTimes(1));
    const { corps } = requeteEnvoyee() as { corps: Record<string, unknown> };
    expect(corps.category_slugs).toEqual(slugsAttendus);
  });

  describe("avec une image enregistrée", () => {
    const ILLUSTRE = { ...ARTICLE, cover: "http://api.test/media/couverture.webp" };

    const enregistrer = () =>
      userEvent.click(
        screen.getByRole("button", { name: "Enregistrer les modifications" }),
      );

    it("montre l'image actuelle", () => {
      afficherEdition(ILLUSTRE);

      expect(apercu()).toHaveAttribute("src", ILLUSTRE.cover);
    });

    it("garde le JSON quand l'image n'est pas touchée", async () => {
      appelReseau.mockResolvedValue(reponse(200, ILLUSTRE));
      afficherEdition(ILLUSTRE);

      await enregistrer();

      await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(1));
      expect(requeteEnvoyee().corps).toEqual({});
    });

    it("envoie un champ image vide quand elle est retirée", async () => {
      const enregistre = { ...ILLUSTRE, cover: null };
      appelReseau.mockResolvedValue(reponse(200, enregistre));
      const onUpdated = afficherEdition(ILLUSTRE);

      await userEvent.click(boutonRetirer());
      expect(apercu()).not.toBeInTheDocument();
      await enregistrer();

      await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(enregistre));
      expect(dernierAppel().options.method).toBe("PATCH");
      expect(champsMultipart()).toEqual({ cover: "" });
    });

    it("garde le classement quand l'image change sans liste de catégories", async () => {
      const classe = { ...ILLUSTRE, categories: [TUTORIELS] };
      appelReseau.mockResolvedValue(reponse(200, classe));
      const onUpdated = afficherEdition(classe, []);

      await userEvent.click(boutonRetirer());
      await enregistrer();

      await waitFor(() => expect(onUpdated).toHaveBeenCalledTimes(1));
      // Même vide, une entrée ferait retirer toutes les catégories par l'API.
      expect(champsMultipart()).not.toHaveProperty("category_slugs");
    });

    it("envoie la nouvelle image à la place de l'actuelle", async () => {
      appelReseau.mockResolvedValue(reponse(200, ILLUSTRE));
      afficherEdition(ILLUSTRE);

      await utilisateur().upload(champImage(), PHOTO);
      expect(apercu()).toHaveAttribute("src", "blob:photo.jpg");
      await enregistrer();

      await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(1));
      expect(champsMultipart()).toMatchObject({ cover: PHOTO });
    });
  });

  it("annonce en français un article supprimé entre-temps", async () => {
    appelReseau.mockResolvedValue(
      reponse(404, { detail: "No Article matches the given query." }),
    );
    const onUpdated = afficherEdition();

    await remplacerEtEnregistrer(TITRE, CONTENU);

    await waitFor(() =>
      expect(alerte()).toHaveTextContent(
        "Cet article n'est plus disponible : il a été retiré ou supprimé entre-temps.",
      ),
    );
    expect(onUpdated).not.toHaveBeenCalled();
  });

  it("garde le message des droits sur un 403", async () => {
    appelReseau.mockResolvedValue(
      reponse(403, { detail: "You do not have permission." }),
    );
    afficherEdition();

    await remplacerEtEnregistrer(TITRE, CONTENU);

    await waitFor(() =>
      expect(alerte()).toHaveTextContent(
        "Vous n'avez pas les droits nécessaires pour cette action.",
      ),
    );
  });
});
