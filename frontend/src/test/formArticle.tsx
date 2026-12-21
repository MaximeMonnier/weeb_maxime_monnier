import { vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import FormArticle from "../components/common/Blog/FormArticle";
import type { Categorie } from "../types/article";
import { couperLeReseau, retablirLeReseau } from "./reseau";

export const ACTUALITES = { name: "Actualités", slug: "actualites" };
export const TUTORIELS = { name: "Tutoriels", slug: "tutoriels" };
export const CATEGORIES: Categorie[] = [ACTUALITES, TUTORIELS];

// Sans jeton : sinon apiFetch renouvellerait sur le 401 et ferait un second appel.
export function afficherFormulaire() {
  const onCreated = vi.fn();
  render(<FormArticle categories={CATEGORIES} onCreated={onCreated} />);
  return onCreated;
}

export const champTitre = () => screen.getByLabelText("Titre de l'article");
export const champContenu = () => screen.getByLabelText("Contenu de l'article");
export const alerte = () => screen.getByRole("alert");
export const champImage = () => screen.getByLabelText("Image de couverture");
export const apercu = () => screen.queryByAltText("Aperçu de l'image de couverture");
export const boutonRetirer = () => screen.getByRole("button", { name: "Retirer l'image" });
export const caseBrouillon = () => screen.getByLabelText("Enregistrer comme brouillon");
export const groupeCategories = () => screen.getByRole("group", { name: "Catégories" });
export const caseCategorie = (nom: string) => screen.getByLabelText(nom);

export function image(nom: string, type: string, octets = 1024) {
  return new File([new Uint8Array(octets)], nom, { type });
}
export const PHOTO = image("photo.jpg", "image/jpeg");

// Sinon user-event filtrerait le GIF, que « Tous les fichiers » laisse passer.
export const utilisateur = () => userEvent.setup({ applyAccept: false });

export const TITRE = "Mon premier article";
export const CONTENU = "Un contenu assez long pour passer.";

// Saisies non vides : les règles du formulaire refusent tout champ vide.
export async function remplirEtEnvoyer(
  titre: string,
  contenu: string,
  bouton = "Publier l'article",
) {
  await userEvent.type(champTitre(), titre);
  await userEvent.type(champContenu(), contenu);
  await userEvent.click(screen.getByRole("button", { name: bouton }));
}

export const BOUTON_BROUILLON = "Enregistrer le brouillon";

// Corps du `beforeEach` des tests du formulaire d'article.
export function preparerLeFormulaire() {
  couperLeReseau();
  // jsdom n'a pas d'URL d'objet.
  URL.createObjectURL = vi.fn((fichier: Blob) => `blob:${(fichier as File).name}`);
  URL.revokeObjectURL = vi.fn();
}

// Corps du `afterEach` des tests du formulaire d'article.
export function rangerLeFormulaire() {
  cleanup();
  retablirLeReseau();
  localStorage.clear();
}
