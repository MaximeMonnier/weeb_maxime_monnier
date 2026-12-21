import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { ROUTES } from "./routes";
import { routesDeLApp } from "./test/routes";
import { ARTICLE } from "./test/articles";
import { rendre } from "./test/rendu";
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
  rendre(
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

  it("titre une page inconnue « Page introuvable » et l'affiche sous son 404", async () => {
    rendreA("/une-page-qui-n-existe-pas");
    await waitFor(() =>
      expect(document.title).toBe(`Page introuvable${SUFFIXE}`),
    );
    expect(
      await screen.findByRole("heading", { level: 1, name: "404" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { level: 2, name: "Page introuvable" }),
    ).toBeTruthy();
  });

  it("titre le détail d'un article par le titre de l'article", async () => {
    repondreSelonLAdresse();
    appelReseau.mockResolvedValue(reponse(200, ARTICLE));
    rendreA(`/articles/${ARTICLE.id}`);
    await waitFor(() =>
      expect(document.title).toBe(`${ARTICLE.title}${SUFFIXE}`),
    );
  });
});
