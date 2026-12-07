import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import FormArticle from "./FormArticle";
import type { Article, Categorie } from "../../../types/article";
import { TAILLE_IMAGE_MAX, TEXTE_AIDE_COUVERTURE } from "./couverture";
import { ARTICLE } from "../../../test/articles";
import {
  appelReseau,
  champsMultipart,
  couperLeReseau,
  dernierAppel,
  reponse,
  requeteEnvoyee,
  retablirLeReseau,
} from "../../../test/reseau";

const ACTUALITES = { name: "Actualités", slug: "actualites" };
const TUTORIELS = { name: "Tutoriels", slug: "tutoriels" };
const CATEGORIES: Categorie[] = [ACTUALITES, TUTORIELS];

// Sans jeton : sinon apiFetch renouvellerait sur le 401 et ferait un second appel.
function afficherFormulaire() {
  const onCreated = vi.fn();
  render(<FormArticle categories={CATEGORIES} onCreated={onCreated} />);
  return onCreated;
}

const champTitre = () => screen.getByLabelText("Titre de l'article");
const champContenu = () => screen.getByLabelText("Contenu de l'article");
const alerte = () => screen.getByRole("alert");
const champImage = () => screen.getByLabelText("Image de couverture");
const apercu = () => screen.queryByAltText("Aperçu de l'image de couverture");
const boutonRetirer = () => screen.getByRole("button", { name: "Retirer l'image" });
const caseBrouillon = () => screen.getByLabelText("Enregistrer comme brouillon");
const groupeCategories = () => screen.getByRole("group", { name: "Catégories" });
const caseCategorie = (nom: string) => screen.getByLabelText(nom);

function image(nom: string, type: string, octets = 1024) {
  return new File([new Uint8Array(octets)], nom, { type });
}
const PHOTO = image("photo.jpg", "image/jpeg");

// Sinon user-event filtrerait le GIF, que « Tous les fichiers » laisse passer.
const utilisateur = () => userEvent.setup({ applyAccept: false });

const TITRE = "Mon premier article";
const CONTENU = "Un contenu assez long pour passer.";

// Saisies non vides : les règles du formulaire refusent tout champ vide.
async function remplirEtEnvoyer(
  titre: string,
  contenu: string,
  bouton = "Publier l'article",
) {
  await userEvent.type(champTitre(), titre);
  await userEvent.type(champContenu(), contenu);
  await userEvent.click(screen.getByRole("button", { name: bouton }));
}

const BOUTON_BROUILLON = "Enregistrer le brouillon";

beforeEach(() => {
  couperLeReseau();
  // jsdom n'a pas d'URL d'objet.
  URL.createObjectURL = vi.fn((fichier: Blob) => `blob:${(fichier as File).name}`);
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  retablirLeReseau();
  localStorage.clear();
});

describe("FormArticle — refus avant tout appel", () => {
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

describe("FormArticle — réponse de l'API", () => {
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

describe("FormArticle — statut de l'article", () => {
  it("range sous la case le refus que l'API adresse au statut", async () => {
    const refus = "« archive » n'est pas un choix valide.";
    appelReseau.mockResolvedValue(reponse(400, { status: [refus] }));
    afficherFormulaire();

    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(caseBrouillon()).toHaveAccessibleDescription(refus));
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

describe("FormArticle — classement de l'article", () => {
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

  it("envoie une entrée vide quand les catégories sont toutes décochées", async () => {
    appelReseau.mockResolvedValue(reponse(201));
    afficherFormulaire();

    await utilisateur().upload(champImage(), PHOTO);
    await userEvent.click(caseCategorie(ACTUALITES.name));
    await userEvent.click(caseCategorie(ACTUALITES.name));
    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(1));
    expect(slugsMultipart()).toEqual([""]);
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
    expect(alerte()).toBeEmptyDOMElement();
  });
});

describe("FormArticle — aide à la saisie", () => {
  it("montre le mémo Markdown sous le champ du texte", () => {
    afficherFormulaire();

    // En dur : un fichier de composant ne peut exporter que le composant (react-refresh).
    expect(champContenu()).toHaveAccessibleDescription(
      "Mise en forme Markdown : ## Titre de section · - élément de liste · **gras** · [texte du lien](https://…). Une ligne vide sépare deux paragraphes.",
    );
  });
});

describe("FormArticle — image de couverture", () => {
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

  it("ne déplace pas le focus quand une création réussie vide l'image", async () => {
    appelReseau.mockResolvedValue(reponse(201));
    const onCreated = afficherFormulaire();

    await utilisateur().upload(champImage(), PHOTO);
    await remplirEtEnvoyer(TITRE, CONTENU);

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(champImage()).not.toHaveFocus();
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

describe("FormArticle — modification d'un article", () => {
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

  it("préremplit les champs avec l'article actuel", () => {
    afficherEdition();

    expect(champTitre()).toHaveValue(ARTICLE.title);
    expect(champContenu()).toHaveValue(ARTICLE.content);
  });

  it("envoie le titre, le contenu et le statut en PATCH vers l'article", async () => {
    const enregistre = { ...ARTICLE, title: TITRE, content: CONTENU };
    appelReseau.mockResolvedValue(reponse(200, enregistre));
    const onUpdated = afficherEdition();

    await remplacerEtEnregistrer(TITRE, CONTENU);

    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(enregistre));
    expect(requeteEnvoyee()).toEqual({
      url: expect.stringMatching(/\/articles\/1\/$/),
      methode: "PATCH",
      corps: {
        title: TITRE,
        content: CONTENU,
        status: "published",
        category_slugs: [],
      },
    });
  });

  it("l'édition d'un brouillon coche la case, la décocher publie", async () => {
    const brouillon = { ...ARTICLE, status: "draft" as const, published_at: null };
    appelReseau.mockResolvedValue(reponse(200, { ...brouillon, status: "published" }));
    const onUpdated = afficherEdition(brouillon);

    expect(caseBrouillon()).toBeChecked();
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
      category_slugs: [TUTORIELS.slug, ACTUALITES.slug],
    });
  });

  it.each([
    ["retire de l'envoi une catégorie disparue de la liste", [ACTUALITES], [ACTUALITES.slug]],
    ["n'envoie aucun classement quand la liste n'a pas pu être lue", [], undefined],
  ])("%s", async (_cas, liste, slugsAttendus) => {
    const classe = { ...ARTICLE, categories: [ACTUALITES, TUTORIELS] };
    appelReseau.mockResolvedValue(reponse(200, classe));
    const onUpdated = afficherEdition(classe, liste);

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
      expect(requeteEnvoyee().corps).toEqual({
        title: ILLUSTRE.title,
        content: ILLUSTRE.content,
        status: "published",
        category_slugs: [],
      });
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
      expect(champsMultipart()).toEqual({
        title: ILLUSTRE.title,
        content: ILLUSTRE.content,
        status: "published",
        category_slugs: "",
        cover: "",
      });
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
        "Cet article n'existe plus : il a été supprimé entre-temps.",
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
