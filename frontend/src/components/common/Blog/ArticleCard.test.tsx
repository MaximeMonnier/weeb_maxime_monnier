import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ArticleCard from "./ArticleCard";
import { ROUTES } from "../../../routes";
import type { ArticleListItem } from "../../../types/article";

const ARTICLE: ArticleListItem = {
  id: 7,
  title: "Premier article",
  excerpt: "Un extrait de test.",
  excerpt_truncated: false,
  cover: null,
  author: "Jean Dupont",
  status: "published",
  created_at: "2026-09-01T10:00:00Z",
};

// Chemin lu dans ROUTES : renommer la route du détail fait tomber le test.
const ROUTE_DU_DETAIL = ROUTES.find(({ path }) => path === "/articles/:id");

function PageDuDetail() {
  return <p>Page du détail {useParams().id}</p>;
}

afterEach(cleanup);

describe("ArticleCard", () => {
  it("mène au détail de l'article", async () => {
    if (!ROUTE_DU_DETAIL) throw new Error("/articles/:id a quitté ROUTES.");
    render(
      <MemoryRouter initialEntries={["/blog"]}>
        <Routes>
          <Route path="/blog" element={<ArticleCard article={ARTICLE} />} />
          <Route path={ROUTE_DU_DETAIL.path} element={<PageDuDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByText(ARTICLE.title));

    expect(
      await screen.findByText(`Page du détail ${ARTICLE.id}`),
    ).toBeInTheDocument();
  });

  it("affiche Brouillon pour un brouillon", () => {
    render(
      <MemoryRouter>
        <ArticleCard article={{ ...ARTICLE, status: "draft" }} />
      </MemoryRouter>,
    );

    expect(screen.getByText("Brouillon")).toBeInTheDocument();
  });

  it("n'affiche pas Brouillon pour un article publié", () => {
    render(
      <MemoryRouter>
        <ArticleCard article={ARTICLE} />
      </MemoryRouter>,
    );

    expect(screen.queryByText("Brouillon")).not.toBeInTheDocument();
  });

  it("affiche l'extrait en texte simple", () => {
    const extrait = "## Titre\n\nUn **mot** et - rien";
    render(
      <MemoryRouter>
        <ArticleCard article={{ ...ARTICLE, excerpt: extrait }} />
      </MemoryRouter>,
    );

    const paragraphe = screen.getByText("Titre", { exact: false });
    expect(paragraphe).toHaveTextContent("Titre Un mot et - rien");
    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(document.querySelector("strong")).toBeNull();
  });
});
