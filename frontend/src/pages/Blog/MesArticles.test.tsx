import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, screen } from "@testing-library/react";
import { MemoryRouter, RouterProvider, createMemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import MesArticles from "./MesArticles";
import { saveTokens } from "../../lib/tokens";
import type { ArticleListItem } from "../../types/article";
import { ARTICLE_DE_LISTE } from "../../test/articles";
import { rendre } from "../../test/rendu";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  reponsePage,
  retablirLeReseau,
} from "../../test/reseau";

const ARTICLE_PUBLIE = { ...ARTICLE_DE_LISTE, title: "Mon article publié" };

const BROUILLON: ArticleListItem = {
  ...ARTICLE_PUBLIE,
  id: 2,
  title: "Mon brouillon",
  status: "draft",
};

function rendreLaPage() {
  rendre(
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

  it("au membre : appelle /articles/mine/ et affiche ses articles", async () => {
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    rendreLaPage();

    expect(await screen.findByText(BROUILLON.title)).toBeInTheDocument();
    expect(screen.getByText(ARTICLE_PUBLIE.title)).toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledOnce();
    expect(appelReseau).toHaveBeenCalledWith(
      `${import.meta.env.VITE_API_URL}/articles/mine/?page=1`,
      expect.anything(),
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Mes articles",
    );
  });

  it("rend ses articles sans les relire au retour arrière", async () => {
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    const router = createMemoryRouter(
      [
        { path: "/mes-articles", element: <MesArticles /> },
        { path: "/ailleurs", element: <p>Page ailleurs</p> },
      ],
      { initialEntries: ["/mes-articles"] },
    );
    rendre(<RouterProvider router={router} />);
    await screen.findByText(BROUILLON.title);
    await act(() => router.navigate("/ailleurs"));
    expect(screen.queryByText(BROUILLON.title)).not.toBeInTheDocument();

    await act(() => router.navigate(-1));

    expect(screen.getByText(BROUILLON.title)).toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledOnce();
  });

  it("une session expirée ramène au message réservé aux membres", async () => {
    appelReseau.mockResolvedValue(reponse(401, { detail: "Jeton expiré" }));
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    rendreLaPage();

    expect(
      await screen.findByText(/Cette page est réservée aux membres/),
    ).toBeInTheDocument();
    expect(localStorage.getItem("refresh")).toBeNull();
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
