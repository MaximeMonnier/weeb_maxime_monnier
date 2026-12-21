import { cleanup, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ArticleDetails from "../pages/Blog/ArticleDetails";
import { ARTICLE } from "./articles";
import { simulerLesDialogues } from "./modale";
import { rendre } from "./rendu";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  repondreSelonLAdresse,
  retablirLeReseau,
} from "./reseau";

export const ARTICLE_SUIVANT = {
  ...ARTICLE,
  id: 2,
  title: "Deuxième article",
  content: "Un autre texte.",
};

export function reponseArticle(article: typeof ARTICLE) {
  return reponse(200, article);
}

export const CHARGEMENT = "Chargement…";
export const INTROUVABLE = "Article introuvable";

export const RETOUR_AUX_ARTICLES = { name: "Retour aux articles" };

// La première : la liste des commentaires, plus bas, a la sienne.
export const alerte = () => screen.getAllByRole("alert")[0];

export function rendreLeDetail(chemin = "/articles/1") {
  rendre(
    <MemoryRouter initialEntries={[chemin]}>
      <Link to={`/articles/${ARTICLE_SUIVANT.id}`}>Article suivant</Link>
      <Routes>
        <Route path="/articles/:id" element={<ArticleDetails />} />
        <Route path="/blog" element={<p>Liste des articles</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

export function preparerLeDetail() {
  simulerLesDialogues();
  couperLeReseau();
  repondreSelonLAdresse();
  appelReseau.mockResolvedValue(reponseArticle(ARTICLE));
}

export function rangerLeDetail() {
  cleanup();
  retablirLeReseau();
}
