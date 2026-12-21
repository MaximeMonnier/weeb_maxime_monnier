import { expect } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import Blog from "../pages/Blog/Blog";
import type { Categorie } from "../types/article";
import { ARTICLE_DE_LISTE as ARTICLE } from "./articles";
import { PageDeConnexion, SondeDAdresse } from "./blogComposants";
import {
  appelCategories,
  appelReseau,
  couperLeReseau,
  reponse,
  reponsePage,
  repondreSelonLAdresse,
  retablirLeReseau,
} from "./reseau";
import { simulerLesDialogues } from "./modale";
import { rendre } from "./rendu";

export const ARTICLE_PLUS_ANCIEN = { ...ARTICLE, id: 2, title: "Article plus ancien" };

export const PAGE_2 = "http://localhost:8000/api/articles/?page=2";

export const CATEGORIES: Categorie[] = [
  { name: "Design", slug: "design" },
  { name: "Code", slug: "code" },
];

export function rendreLeBlog(entree = "/blog") {
  rendre(
    <MemoryRouter initialEntries={[entree]}>
      <Routes>
        <Route path="/blog" element={<Blog />} />
        <Route path="/login" element={<PageDeConnexion />} />
      </Routes>
      <SondeDAdresse />
    </MemoryRouter>,
  );
}

export async function afficherLeBlog() {
  rendreLeBlog();
  // Attendre la liste : sinon un rendu tombe après le cas.
  expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();
}

export const ARTICLE_PUBLIE = { ...ARTICLE, id: 3, title: "Article tout juste publié" };

// Dans la fenêtre de création déjà ouverte.
export async function publierUnArticle(bouton = "Publier l'article") {
  await userEvent.type(
    screen.getByLabelText("Titre de l'article"),
    ARTICLE_PUBLIE.title,
  );
  await userEvent.type(
    screen.getByLabelText("Contenu de l'article"),
    "Un contenu assez long pour être publié.",
  );
  await userEvent.click(screen.getByRole("button", { name: bouton }));
}

export const BOUTON_DE_CREATION = { name: "Créer un article" };
export const LIEN_DE_CONNEXION = { name: "Se connecter pour publier" };
export const BOUTON_PAGE_SUIVANTE = { name: "Voir plus d'articles" };

export const LISTE_VIDE = "Aucun article n'a encore été publié.";
export const SERVEUR_INJOIGNABLE =
  "Le serveur est injoignable. Vérifiez votre connexion, puis réessayez.";
export const SERVICE_INDISPONIBLE =
  "Le service est momentanément indisponible. Réessayez dans un instant.";

export const alerte = () => screen.getByRole("alert");

// L'adresse d'un appel se lit par ses paramètres : `page=` s'ajoute en fin d'URL.
// La base, parce qu'en CI VITE_API_URL vaut `/api`, relatif : `new URL` seul lèverait.
export const parametres = (url: string) =>
  new URL(url, window.location.origin).searchParams;
export const adresse = () => screen.getByTestId("adresse");

// Corps du `beforeEach` des tests du blog.
export function preparerLeBlog() {
  couperLeReseau();
  appelReseau.mockResolvedValue(reponsePage([ARTICLE]));
  repondreSelonLAdresse();
  appelCategories.mockResolvedValue(reponse(200, CATEGORIES));
  simulerLesDialogues();
}

// Corps du `afterEach` des tests du blog.
export function rangerLeBlog() {
  cleanup();
  retablirLeReseau();
  localStorage.clear();
}
