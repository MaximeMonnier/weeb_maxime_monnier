import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import MesArticles from "./MesArticles";
import { saveTokens } from "../../lib/tokens";
import type { ArticleListItem } from "../../types/article";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  retablirLeReseau,
} from "../../test/reseau";

const ARTICLE_PUBLIE: ArticleListItem = {
  id: 1,
  title: "Mon article publié",
  excerpt: "Un extrait de test.",
  excerpt_truncated: false,
  cover: null,
  author: "Jean Dupont",
  status: "published",
  created_at: "2026-09-01T10:00:00Z",
};

const BROUILLON: ArticleListItem = {
  ...ARTICLE_PUBLIE,
  id: 2,
  title: "Mon brouillon",
  status: "draft",
};

const ARTICLE_ANCIEN: ArticleListItem = {
  ...ARTICLE_PUBLIE,
  id: 3,
  title: "Mon plus ancien article",
};

function reponsePage(results: ArticleListItem[], next: string | null = null) {
  return reponse(200, { count: results.length, next, previous: null, results });
}

const PAGE_2 = "http://localhost:8000/api/articles/mine/?page=2";

function rendreLaPage() {
  render(
    <MemoryRouter initialEntries={["/mes-articles"]}>
      <MesArticles />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  couperLeReseau();
  appelReseau.mockResolvedValue(reponsePage([ARTICLE_PUBLIE, BROUILLON]));
});

afterEach(() => {
  cleanup();
  retablirLeReseau();
  localStorage.clear();
});

describe("MesArticles", () => {
  it("au visiteur : message réservé aux membres, aucun appel réseau", async () => {
    rendreLaPage();

    expect(
      screen.getByText(/Cette page est réservée aux membres/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Connectez-vous" })).toHaveAttribute(
      "href",
      "/login",
    );
    // Laisser partir un éventuel appel avant de constater qu'il n'y en a pas.
    await Promise.resolve();
    expect(appelReseau).not.toHaveBeenCalled();
  });

  it("au membre : appelle /articles/mine/ et affiche ses articles, brouillon marqué", async () => {
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    rendreLaPage();

    expect(await screen.findByText(BROUILLON.title)).toBeInTheDocument();
    expect(screen.getByText(ARTICLE_PUBLIE.title)).toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledOnce();
    expect(appelReseau).toHaveBeenCalledWith(
      `${import.meta.env.VITE_API_URL}/articles/mine/?page=1`,
      expect.anything(),
    );
    // Une seule mention : celle du brouillon, pas de l'article publié.
    expect(screen.getAllByText("Brouillon")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Mes articles",
    );
  });

  it("Voir plus charge la page 2", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE_PUBLIE], PAGE_2))
      .mockResolvedValueOnce(reponsePage([ARTICLE_ANCIEN]));
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    rendreLaPage();
    await screen.findByText(ARTICLE_PUBLIE.title);

    await userEvent.click(
      screen.getByRole("button", { name: "Voir plus d'articles" }),
    );

    expect(await screen.findByText(ARTICLE_ANCIEN.title)).toBeInTheDocument();
    expect(appelReseau).toHaveBeenLastCalledWith(
      `${import.meta.env.VITE_API_URL}/articles/mine/?page=2`,
      expect.anything(),
    );
  });

  it("sans article : annonce la liste vide et renvoie au blog", async () => {
    appelReseau.mockResolvedValueOnce(reponsePage([]));
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    rendreLaPage();

    expect(
      await screen.findByText("Vous n'avez encore écrit aucun article."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Aller au blog" })).toHaveAttribute(
      "href",
      "/blog",
    );
  });
});
