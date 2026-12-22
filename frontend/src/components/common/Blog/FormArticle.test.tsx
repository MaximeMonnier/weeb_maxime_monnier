import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import FormArticle from "./FormArticle";
import {
  ACTUALITES,
  afficherFormulaire,
  BOUTON_BROUILLON,
  caseBrouillon,
  caseCategorie,
  CATEGORIES,
  champContenu,
  champImage,
  champTitre,
  CONTENU,
  groupeCategories,
  PHOTO,
  preparerLeFormulaire,
  remplirEtEnvoyer,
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

describe("FormArticle : refus avant tout appel", () => {
  it("refuse un titre fait d'espaces", async () => {
    afficherFormulaire();

    await remplirEtEnvoyer("   ", CONTENU);

    expect(screen.getByText("Le titre est requis")).toBeInTheDocument();
    expect(appelReseau).not.toHaveBeenCalled();
  });

  it("refuse un contenu de moins de dix caractères", async () => {
    afficherFormulaire();

    await remplirEtEnvoyer(TITRE, "court");

    expect(
      screen.getByText("Le contenu doit contenir au moins 10 caractères"),
    ).toBeInTheDocument();
    expect(appelReseau).not.toHaveBeenCalled();
  });
});

describe("FormArticle : réponse de l'API", () => {
  it("envoie le titre, le contenu et le statut publié", async () => {
    appelReseau.mockResolvedValue(reponse(201));
    afficherFormulaire();

    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(1));
    expect(requeteEnvoyee()).toEqual({
      url: expect.stringMatching(/\/articles\/$/),
      methode: "POST",
      corps: {
        title: TITRE,
        content: CONTENU,
        status: "published",
        category_slugs: [],
      },
    });
  });

  it("prévient la page et vide les champs après la publication", async () => {
    appelReseau.mockResolvedValue(reponse(201));
    const onCreated = afficherFormulaire();

    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(champTitre()).toHaveValue("");
    expect(champContenu()).toHaveValue("");
  });

  it("garde un titre de 200 emojis collé et l'envoie entier", async () => {
    const titre = "🎉".repeat(200);
    appelReseau.mockResolvedValue(reponse(201));
    afficherFormulaire();

    await userEvent.click(champTitre());
    await userEvent.paste(titre);
    await userEvent.type(champContenu(), CONTENU);
    await userEvent.click(screen.getByRole("button", { name: "Publier l'article" }));

    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(1));
    expect(requeteEnvoyee().corps).toMatchObject({ title: titre });
  });

  it("range sous le titre le refus que l'API lui adresse", async () => {
    const refus = "Assurez-vous que ce champ comporte au plus 200 caractères.";
    appelReseau.mockResolvedValue(reponse(400, { title: [refus] }));
    const onCreated = afficherFormulaire();

    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(champTitre()).toHaveAccessibleDescription(refus));
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("bloque la saisie pendant l'envoi", async () => {
    appelReseau.mockReturnValue(new Promise(() => {}));
    afficherFormulaire();

    await remplirEtEnvoyer(TITRE, CONTENU);

    expect(champTitre()).toBeDisabled();
    expect(champContenu()).toBeDisabled();
    expect(caseBrouillon()).toBeDisabled();
    expect(caseCategorie(ACTUALITES.name)).toBeDisabled();
  });

  it("annonce une session finie sur un 401", async () => {
    appelReseau.mockResolvedValue(reponse(401, { detail: "Token invalide" }));
    afficherFormulaire();

    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() =>
      expect(alerte()).toHaveTextContent(
        /^Vous devez être connecté pour publier,.*il ne sera pas conservé\.$/,
      ),
    );
    expect(appelReseau).toHaveBeenCalledTimes(1);
    // Au-dessus du bouton : en haut du formulaire, le refus serait hors de vue dans la fenêtre.
    expect(alerte().closest("fieldset")).not.toBeNull();
    expect(alerte().nextElementSibling).toContainElement(
      screen.getByRole("button", { name: "Publier l'article" }),
    );
  });
});

describe("FormArticle : statut de l'article", () => {
  it("range sous la case le refus que l'API adresse au statut", async () => {
    const refus = "« archive » n'est pas un choix valide.";
    appelReseau.mockResolvedValue(reponse(400, { status: [refus] }));
    afficherFormulaire();

    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(caseBrouillon()).toHaveAccessibleDescription(refus));
    await waitFor(() => expect(caseBrouillon()).toHaveFocus());
  });

  it("laisse la case décochée à la création et la relie à son aide", () => {
    afficherFormulaire();

    expect(caseBrouillon()).not.toBeChecked();
    expect(caseBrouillon()).toHaveAccessibleDescription(
      "Un brouillon n'est visible que par vous.",
    );
  });

  it("nomme le bouton selon la case brouillon", async () => {
    afficherFormulaire();

    expect(screen.getByRole("button", { name: "Publier l'article" })).toBeInTheDocument();
    await userEvent.click(caseBrouillon());
    expect(screen.getByRole("button", { name: BOUTON_BROUILLON })).toBeInTheDocument();
    await userEvent.click(caseBrouillon());
    expect(screen.getByRole("button", { name: "Publier l'article" })).toBeInTheDocument();
  });

  it("une case cochée envoie un brouillon", async () => {
    appelReseau.mockResolvedValue(reponse(201));
    afficherFormulaire();

    await userEvent.click(caseBrouillon());
    await remplirEtEnvoyer(TITRE, CONTENU, BOUTON_BROUILLON);

    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(1));
    expect(requeteEnvoyee().corps).toEqual({
      title: TITRE,
      content: CONTENU,
      status: "draft",
      category_slugs: [],
    });
  });

  it("le brouillon part aussi en multipart avec une image", async () => {
    appelReseau.mockResolvedValue(reponse(201));
    afficherFormulaire();

    await utilisateur().upload(champImage(), PHOTO);
    await userEvent.click(caseBrouillon());
    await remplirEtEnvoyer(TITRE, CONTENU, BOUTON_BROUILLON);

    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(1));
    expect(champsMultipart()).toMatchObject({ status: "draft", cover: PHOTO });
  });

  it("remet la case à décoché après une création réussie", async () => {
    appelReseau.mockResolvedValue(reponse(201));
    const onCreated = afficherFormulaire();

    await userEvent.click(caseBrouillon());
    await remplirEtEnvoyer(TITRE, CONTENU, BOUTON_BROUILLON);

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(caseBrouillon()).not.toBeChecked();
  });
});

describe("FormArticle : classement de l'article", () => {
  // `champsMultipart()` ne garde que la dernière entrée d'une clé répétée.
  const slugsMultipart = () => {
    champsMultipart();
    return (dernierAppel().options.body as FormData).getAll("category_slugs");
  };

  it("propose une case par catégorie dans un groupe titré, décochées à la création", () => {
    afficherFormulaire();

    const groupe = within(groupeCategories());
    expect(groupe.getAllByRole("checkbox")).toHaveLength(CATEGORIES.length);
    expect(caseCategorie(ACTUALITES.name)).not.toBeChecked();
    expect(caseCategorie(TUTORIELS.name)).not.toBeChecked();
  });

  it("n'affiche aucun groupe quand la liste est vide", () => {
    render(<FormArticle categories={[]} />);

    // Le `fieldset` du formulaire est lui-même un groupe, sans nom.
    expect(screen.queryByRole("group", { name: "Catégories" })).not.toBeInTheDocument();
  });

  it("coche des catégories et les envoie en JSON", async () => {
    appelReseau.mockResolvedValue(reponse(201));
    afficherFormulaire();

    await userEvent.click(caseCategorie(ACTUALITES.name));
    await userEvent.click(caseCategorie(TUTORIELS.name));
    await userEvent.click(caseCategorie(ACTUALITES.name));
    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(1));
    expect(requeteEnvoyee().corps).toEqual({
      title: TITRE,
      content: CONTENU,
      status: "published",
      category_slugs: [TUTORIELS.slug],
    });
  });

  it("envoie les catégories en multipart avec l'image", async () => {
    appelReseau.mockResolvedValue(reponse(201));
    afficherFormulaire();

    await utilisateur().upload(champImage(), PHOTO);
    await userEvent.click(caseCategorie(ACTUALITES.name));
    await userEvent.click(caseCategorie(TUTORIELS.name));
    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(1));
    expect(slugsMultipart()).toEqual([ACTUALITES.slug, TUTORIELS.slug]);
  });

  it("décoche tout après une création réussie", async () => {
    appelReseau.mockResolvedValue(reponse(201));
    const onCreated = afficherFormulaire();

    await userEvent.click(caseCategorie(ACTUALITES.name));
    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(caseCategorie(ACTUALITES.name)).not.toBeChecked();
  });

  it("affiche sous le groupe le refus de l'API sur les catégories", async () => {
    const refus = "Catégorie inconnue : « fantome ».";
    appelReseau.mockResolvedValue(reponse(400, { category_slugs: [refus] }));
    afficherFormulaire();

    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() =>
      expect(groupeCategories()).toHaveAccessibleDescription(refus),
    );
    await waitFor(() => expect(caseCategorie(ACTUALITES.name)).toHaveFocus());
    expect(alerte()).toBeEmptyDOMElement();
  });
});
