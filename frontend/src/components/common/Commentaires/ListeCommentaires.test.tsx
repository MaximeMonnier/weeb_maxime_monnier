import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ListeCommentaires from "./ListeCommentaires";
import { saveTokens } from "../../../lib/tokens";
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

// Le formulaire sous la liste porte un lien de connexion : il lui faut un routeur.
function afficher(peutMasquer?: boolean) {
  return render(
    <MemoryRouter>
      <ListeCommentaires articleId={7} peutMasquer={peutMasquer} />
    </MemoryRouter>,
  );
}

const MASQUER_PREMIER = { name: "Masquer le commentaire de Jean Dupont" };

beforeEach(() => {
  couperLeReseau();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  retablirLeReseau();
});

describe("ListeCommentaires", () => {
  it("demande les commentaires de l'article et dit qu'il n'y en a aucun", async () => {
    appelReseau.mockResolvedValue(reponse(200, PAGE_VIDE));
    afficher();

    expect(
      await screen.findByText("Aucun commentaire pour l'instant."),
    ).toBeInTheDocument();
    expect(dernierAppel().url).toBe(
      `${import.meta.env.VITE_API_URL}/articles/7/comments/?page=1`,
    );
  });

  it("affiche chaque commentaire signé « Par … le … »", async () => {
    appelReseau.mockResolvedValue(page([PREMIER, SECOND]));
    afficher();

    expect(await screen.findByText(PREMIER.content)).toBeInTheDocument();
    expect(screen.getByText(SECOND.content)).toBeInTheDocument();
    expect(screen.getByText("Par Jean Dupont le 01/09/2026")).toBeInTheDocument();
    expect(screen.getByText("Par Marie Curie le 02/09/2026")).toBeInTheDocument();
    expect(screen.queryByRole("button", VOIR_PLUS)).not.toBeInTheDocument();
  });

  it("ajoute la page suivante au clic sur « Voir plus de commentaires »", async () => {
    appelReseau
      .mockResolvedValueOnce(page([PREMIER], "http://api/suivante"))
      .mockResolvedValueOnce(page([SECOND]));
    afficher();

    await userEvent.click(await screen.findByRole("button", VOIR_PLUS));

    expect(await screen.findByText(SECOND.content)).toBeInTheDocument();
    expect(screen.getByText(PREMIER.content)).toBeInTheDocument();
    expect(dernierAppel().url).toBe(
      `${import.meta.env.VITE_API_URL}/articles/7/comments/?page=2`,
    );
    expect(screen.queryByRole("button", VOIR_PLUS)).not.toBeInTheDocument();
  });

  it("recharge la liste après la publication d'un membre", async () => {
    saveTokens({ access: "a", refresh: "r" });
    appelReseau
      .mockResolvedValueOnce(page([]))
      .mockResolvedValueOnce(reponse(201))
      .mockResolvedValueOnce(page([PREMIER]));
    afficher();
    await screen.findByText("Aucun commentaire pour l'instant.");

    await userEvent.type(screen.getByLabelText("Votre commentaire"), PREMIER.content);
    await userEvent.click(screen.getByRole("button", { name: "Publier le commentaire" }));

    expect(await screen.findByText(PREMIER.content, { selector: "p" })).toBeInTheDocument();
    expect(screen.getByLabelText("Votre commentaire")).toHaveValue("");
    expect(dernierAppel().url).toBe(
      `${import.meta.env.VITE_API_URL}/articles/7/comments/?page=1`,
    );
  });

  it("affiche le HTML d'un commentaire comme du texte", async () => {
    const balise = { ...PREMIER, content: "<b>gras</b>" };
    appelReseau.mockResolvedValue(page([balise]));
    const { container } = afficher();

    expect(await screen.findByText("<b>gras</b>")).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
  });

  it("n'affiche aucun bouton Masquer quand peutMasquer est faux", async () => {
    appelReseau.mockResolvedValue(page([PREMIER, SECOND]));
    afficher(false);

    await screen.findByText(PREMIER.content);

    expect(screen.queryByRole("button", { name: /Masquer/ })).not.toBeInTheDocument();
  });

  it("Masquer envoie is_hidden à l'adresse du commentaire puis recharge la liste", async () => {
    appelReseau
      .mockResolvedValueOnce(page([PREMIER, SECOND]))
      .mockResolvedValueOnce(reponse(200, { id: 1, is_hidden: true }))
      .mockResolvedValueOnce(page([SECOND]));
    afficher(true);

    await userEvent.click(await screen.findByRole("button", MASQUER_PREMIER));

    await waitFor(() => expect(screen.queryByText(PREMIER.content)).not.toBeInTheDocument());
    expect(screen.getByText(SECOND.content)).toBeInTheDocument();
    expect(appelReseau.mock.calls[1][0]).toBe(`${import.meta.env.VITE_API_URL}/comments/1/`);
    expect(appelReseau.mock.calls[1][1]).toMatchObject({
      method: "PATCH",
      body: JSON.stringify({ is_hidden: true }),
    });
    expect(dernierAppel().url).toBe(
      `${import.meta.env.VITE_API_URL}/articles/7/comments/?page=1`,
    );
  });

  it("Masquer garde le commentaire et dit le refus quand le serveur répond 403", async () => {
    appelReseau
      .mockResolvedValueOnce(page([PREMIER]))
      .mockResolvedValueOnce(reponse(403, { detail: "Interdit." }));
    afficher(true);

    await userEvent.click(await screen.findByRole("button", MASQUER_PREMIER));

    expect(
      await screen.findByText("Vous n'avez pas les droits nécessaires pour cette action."),
    ).toBeInTheDocument();
    expect(screen.getByText(PREMIER.content)).toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledTimes(2);
  });
});
