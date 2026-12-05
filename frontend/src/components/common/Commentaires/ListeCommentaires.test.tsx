import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import ListeCommentaires from "./ListeCommentaires";
import {
  appelReseau,
  couperLeReseau,
  dernierAppel,
  PAGE_VIDE,
  reponse,
  retablirLeReseau,
} from "../../../test/reseau";
import type { Commentaire } from "../../../types/commentaire";

const PREMIER: Commentaire = {
  id: 1,
  content: "Premier avis.",
  author: "Jean Dupont",
  created_at: "2026-09-01T10:00:00Z",
};

const SECOND: Commentaire = {
  id: 2,
  content: "Second avis.",
  author: "Marie Curie",
  created_at: "2026-09-02T10:00:00Z",
};

const VOIR_PLUS = { name: "Voir plus de commentaires" };

function page(results: Commentaire[], next: string | null = null) {
  return reponse(200, { count: results.length, next, previous: null, results });
}

beforeEach(() => {
  couperLeReseau();
});

afterEach(() => {
  cleanup();
  retablirLeReseau();
});

describe("ListeCommentaires", () => {
  it("demande les commentaires de l'article", async () => {
    appelReseau.mockResolvedValue(reponse(200, PAGE_VIDE));
    render(<ListeCommentaires articleId={7} />);

    await screen.findByText("Aucun commentaire pour l'instant.");
    expect(dernierAppel().url).toBe(
      `${import.meta.env.VITE_API_URL}/articles/7/comments/?page=1`,
    );
  });

  it("affiche chaque commentaire signé « Par … le … »", async () => {
    appelReseau.mockResolvedValue(page([PREMIER, SECOND]));
    render(<ListeCommentaires articleId={7} />);

    expect(await screen.findByText(PREMIER.content)).toBeInTheDocument();
    expect(screen.getByText(SECOND.content)).toBeInTheDocument();
    expect(screen.getByText("Par Jean Dupont le 01/09/2026")).toBeInTheDocument();
    expect(screen.getByText("Par Marie Curie le 02/09/2026")).toBeInTheDocument();
    expect(screen.queryByRole("button", VOIR_PLUS)).not.toBeInTheDocument();
  });

  it("dit qu'il n'y a aucun commentaire", async () => {
    appelReseau.mockResolvedValue(reponse(200, PAGE_VIDE));
    render(<ListeCommentaires articleId={7} />);

    expect(
      await screen.findByText("Aucun commentaire pour l'instant."),
    ).toBeInTheDocument();
  });

  it("ajoute la page suivante au clic sur « Voir plus de commentaires »", async () => {
    appelReseau
      .mockResolvedValueOnce(page([PREMIER], "http://api/suivante"))
      .mockResolvedValueOnce(page([SECOND]));
    render(<ListeCommentaires articleId={7} />);

    await userEvent.click(await screen.findByRole("button", VOIR_PLUS));

    expect(await screen.findByText(SECOND.content)).toBeInTheDocument();
    expect(screen.getByText(PREMIER.content)).toBeInTheDocument();
    expect(dernierAppel().url).toBe(
      `${import.meta.env.VITE_API_URL}/articles/7/comments/?page=2`,
    );
    expect(screen.queryByRole("button", VOIR_PLUS)).not.toBeInTheDocument();
  });

  it("affiche le HTML d'un commentaire comme du texte", async () => {
    const balise = { ...PREMIER, content: "<b>gras</b>" };
    appelReseau.mockResolvedValue(page([balise]));
    const { container } = render(<ListeCommentaires articleId={7} />);

    expect(await screen.findByText("<b>gras</b>")).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
  });
});
