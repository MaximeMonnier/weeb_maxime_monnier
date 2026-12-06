import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { ROUTES } from "./routes";
import { routesDeLApp } from "./test/routes";
import type { Article } from "./types/article";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  repondreSelonLAdresse,
  retablirLeReseau,
} from "./test/reseau";

// Le carrousel de l'accueil n'est pas le sujet, et jsdom n'a ni `ResizeObserver` ni `matchMedia`.
vi.mock("embla-carousel-react", () => ({
  default: () => [() => {}, undefined],
}));

const SUFFIXE = " · Weeb";

function rendreA(chemin: string) {
  render(
    <MemoryRouter initialEntries={[chemin]}>
      <Suspense>
        <Routes>
          {ROUTES.map(({ path, element }) => (
            <Route key={path} path={path} element={element} />
          ))}
        </Routes>
      </Suspense>
    </MemoryRouter>,
  );
}

describe("titre de l'onglet", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false })),
    );
    couperLeReseau();
    // Jamais résolue : la page reste à l'état de chargement.
    appelReseau.mockReturnValue(new Promise(() => {}));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    retablirLeReseau();
  });

  it("pose un titre « … · Weeb » sur chaque route", async () => {
    for (const chemin of routesDeLApp()) {
      rendreA(chemin);
      await waitFor(() => expect(document.title).toMatch(/ · Weeb$/));
      cleanup();
    }
  });

  it("donne à chaque route un titre distinct", async () => {
    const titres: string[] = [];
    for (const chemin of routesDeLApp()) {
      rendreA(chemin);
      await waitFor(() => expect(document.title).toMatch(/ · Weeb$/));
      titres.push(document.title);
      cleanup();
    }
    expect(new Set(titres).size).toBe(titres.length);
  });

  it("titre une page inconnue « Page introuvable »", async () => {
    rendreA("/une-page-qui-n-existe-pas");
    await waitFor(() =>
      expect(document.title).toBe(`Page introuvable${SUFFIXE}`),
    );
  });

  it("titre le détail d'un article par le titre de l'article", async () => {
    repondreSelonLAdresse();
    appelReseau.mockResolvedValue(
      reponse(200, {
        id: 7,
        title: "Un titre d'essai",
        content: "Le texte.",
        cover: null,
        author: "Jean Dupont",
        is_author: false,
        status: "published",
        categories: [],
        published_at: "2026-09-01T10:00:00Z",
        created_at: "2026-09-01T10:00:00Z",
        updated_at: "2026-09-01T10:00:00Z",
      } satisfies Article),
    );
    rendreA("/articles/7");
    await waitFor(() =>
      expect(document.title).toBe(`Un titre d'essai${SUFFIXE}`),
    );
  });
});
