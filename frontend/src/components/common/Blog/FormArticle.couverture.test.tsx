import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import { TAILLE_IMAGE_MAX, TEXTE_AIDE_COUVERTURE } from "./couverture";
import {
  afficherFormulaire,
  apercu,
  boutonRetirer,
  champContenu,
  champImage,
  CONTENU,
  image,
  PHOTO,
  preparerLeFormulaire,
  remplirEtEnvoyer,
  TITRE,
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

describe("FormArticle : aide à la saisie", () => {
  it("montre le mémo Markdown sous le champ du texte", () => {
    afficherFormulaire();

    // En dur : un fichier de composant ne peut exporter que le composant (react-refresh).
    expect(champContenu()).toHaveAccessibleDescription(
      "Mise en forme Markdown : ## Titre de section · - élément de liste · **gras** · [texte du lien](https://…). Une ligne vide sépare deux paragraphes.",
    );
  });
});

describe("FormArticle : image de couverture", () => {
  it("envoie l'image choisie en multipart avec le titre, le contenu et le statut", async () => {
    appelReseau.mockResolvedValue(reponse(201));
    const onCreated = afficherFormulaire();

    await utilisateur().upload(champImage(), PHOTO);
    expect(apercu()).toHaveAttribute("src", "blob:photo.jpg");
    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(dernierAppel().options.method).toBe("POST");
    expect(champsMultipart()).toEqual({
      title: TITRE,
      content: CONTENU,
      status: "published",
      category_slugs: "",
      cover: PHOTO,
    });
    expect(apercu()).not.toBeInTheDocument();
  });

  it("donne le focus au champ image après un retrait", async () => {
    afficherFormulaire();

    await utilisateur().upload(champImage(), PHOTO);
    await userEvent.click(boutonRetirer());

    expect(champImage()).toHaveFocus();
  });

  it("revient au JSON quand l'image choisie est retirée", async () => {
    appelReseau.mockResolvedValue(reponse(201));
    afficherFormulaire();

    await utilisateur().upload(champImage(), PHOTO);
    await userEvent.click(boutonRetirer());
    expect(apercu()).not.toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:photo.jpg");
    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(1));
    expect(requeteEnvoyee().corps).toEqual({
      title: TITRE,
      content: CONTENU,
      status: "published",
      category_slugs: [],
    });
  });

  it.each([
    ["de plus de 5 Mo", image("photo.jpg", "image/jpeg", 5 * 1024 * 1024 + 1), "L'image dépasse 5 Mo."],
    ["hors des trois formats", image("anime.gif", "image/gif"), "Formats acceptés : JPEG, PNG et WebP."],
  ])("refuse une image %s sans rien envoyer", async (_cas, fichier, message) => {
    afficherFormulaire();

    await utilisateur().upload(champImage(), fichier);
    await remplirEtEnvoyer(TITRE, CONTENU);

    expect(champImage()).toHaveAccessibleDescription(message);
    await waitFor(() => expect(champImage()).toHaveFocus());
    expect(appelReseau).not.toHaveBeenCalled();
  });

  it("efface le refus quand une autre image est choisie", async () => {
    afficherFormulaire();

    await utilisateur().upload(champImage(), image("anime.gif", "image/gif"));
    await remplirEtEnvoyer(TITRE, CONTENU);
    await utilisateur().upload(champImage(), PHOTO);

    expect(champImage()).toHaveAccessibleDescription(TEXTE_AIDE_COUVERTURE);
  });

  it("donne en texte d'aide la limite et les formats que le front applique", () => {
    afficherFormulaire();

    const mo = TAILLE_IMAGE_MAX / (1024 * 1024);
    expect(TEXTE_AIDE_COUVERTURE).toBe(`JPEG, PNG ou WebP, ${mo} Mo au plus.`);
    expect(champImage()).toHaveAccessibleDescription(TEXTE_AIDE_COUVERTURE);
  });

  it("range sous le champ le refus que l'API adresse à l'image", async () => {
    const refus = "Formats acceptés : JPEG, PNG et WebP.";
    appelReseau.mockResolvedValue(reponse(400, { cover: [refus] }));
    afficherFormulaire();

    await utilisateur().upload(champImage(), image("faux.png", "image/png"));
    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(champImage()).toHaveAccessibleDescription(refus));
    expect(alerte()).toBeEmptyDOMElement();
  });
});
