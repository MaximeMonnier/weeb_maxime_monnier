import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ListeCommentaires from "./ListeCommentaires";
import { saveTokens } from "../../../lib/tokens";
import { JETONS_VALIDES } from "../../../test/jetons";
import { simulerLesDialogues } from "../../../test/modale";
import { rendre } from "../../../test/rendu";
import {
  appelReseau,
  couperLeReseau,
  dernierAppel,
  PAGE_VIDE,
  reponse,
  reponseDifferee,
  reponsePage,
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

// Le formulaire sous la liste porte un lien de connexion : il lui faut un routeur.
function afficher(peutMasquer?: boolean) {
  return rendre(
    <MemoryRouter>
      <ListeCommentaires articleId={7} peutMasquer={peutMasquer} />
    </MemoryRouter>,
  );
}

const MASQUER_PREMIER = { name: "Masquer le commentaire de Jean Dupont" };

// La liste a sa propre zone `status` : celle du masquage se désigne par son texte.
const zoneDuMasquage = () => screen.getByText("Le commentaire est masqué.");

const fenetre = () => within(screen.getByRole("dialog", { name: "Masquer le commentaire" }));

beforeEach(() => {
  simulerLesDialogues();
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
    appelReseau.mockResolvedValue(reponsePage([PREMIER, SECOND]));
    afficher();

    expect(await screen.findByText(PREMIER.content)).toBeInTheDocument();
    expect(screen.getByText(SECOND.content)).toBeInTheDocument();
    expect(screen.getByText("Par Jean Dupont le 01/09/2026")).toBeInTheDocument();
    expect(screen.getByText("Par Marie Curie le 02/09/2026")).toBeInTheDocument();
    expect(screen.queryByRole("button", VOIR_PLUS)).not.toBeInTheDocument();
  });

  it("ajoute la page suivante au clic sur « Voir plus de commentaires »", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([PREMIER], "http://api/suivante"))
      .mockResolvedValueOnce(reponsePage([SECOND]));
    afficher();

    await userEvent.click(await screen.findByRole("button", VOIR_PLUS));

    expect(await screen.findByText(SECOND.content)).toBeInTheDocument();
    expect(screen.getByText(PREMIER.content)).toBeInTheDocument();
    expect(dernierAppel().url).toBe(
      `${import.meta.env.VITE_API_URL}/articles/7/comments/?page=2`,
    );
    expect(screen.queryByRole("button", VOIR_PLUS)).not.toBeInTheDocument();
  });

  it("montre le commentaire publié même quand il reste des pages", async () => {
    saveTokens(JETONS_VALIDES);
    appelReseau
      .mockResolvedValueOnce(reponsePage([PREMIER], "http://api/suivante"))
      .mockResolvedValueOnce(reponse(201, SECOND));
    afficher();
    await screen.findByText(PREMIER.content);

    await userEvent.type(screen.getByLabelText("Votre commentaire"), SECOND.content);
    await userEvent.click(screen.getByRole("button", { name: "Publier le commentaire" }));

    expect(await screen.findByText(SECOND.content, { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText(PREMIER.content)).toBeInTheDocument();
    expect(screen.getByRole("button", VOIR_PLUS)).toBeInTheDocument();
    expect(screen.getByText("Votre commentaire est publié.")).toBeInTheDocument();
    expect(screen.getByLabelText("Votre commentaire")).toHaveValue("");
    // Le POST est le dernier appel : la liste n'a pas été relue.
    expect(appelReseau).toHaveBeenCalledTimes(2);
  });

  it("affiche le HTML d'un commentaire comme du texte", async () => {
    const balise = { ...PREMIER, content: "<b>gras</b>" };
    appelReseau.mockResolvedValue(reponsePage([balise]));
    const { container } = afficher();

    expect(await screen.findByText("<b>gras</b>")).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
  });

  it("Masquer demande confirmation, envoie is_hidden puis recharge et rend le focus au titre", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([PREMIER, SECOND]))
      .mockResolvedValueOnce(reponse(200, { id: 1, is_hidden: true }))
      .mockResolvedValueOnce(reponsePage([SECOND]));
    afficher(true);

    await userEvent.click(await screen.findByRole("button", MASQUER_PREMIER));
    expect(appelReseau).toHaveBeenCalledTimes(1);
    await userEvent.click(fenetre().getByRole("button", { name: "Masquer" }));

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
    expect(zoneDuMasquage()).toHaveAttribute("role", "status");
    expect(screen.getByRole("heading", { name: "Commentaires" })).toHaveFocus();
  });

  it("Annuler ferme la confirmation sans rien envoyer", async () => {
    appelReseau.mockResolvedValueOnce(reponsePage([PREMIER]));
    afficher(true);

    await userEvent.click(await screen.findByRole("button", MASQUER_PREMIER));
    await userEvent.click(fenetre().getByRole("button", { name: "Annuler" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText(PREMIER.content)).toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledTimes(1);
  });

  it("décrit chaque bouton Masquer par le texte de son commentaire", async () => {
    const autre = { ...SECOND, author: PREMIER.author };
    appelReseau.mockResolvedValueOnce(reponsePage([PREMIER, autre]));
    afficher(true);

    const boutons = await screen.findAllByRole("button", MASQUER_PREMIER);
    expect(boutons[0]).toHaveAccessibleDescription(PREMIER.content);
    expect(boutons[1]).toHaveAccessibleDescription(SECOND.content);
  });

  it("Masquer garde le commentaire et dit le refus quand le serveur répond 403", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([PREMIER]))
      .mockResolvedValueOnce(reponse(403, { detail: "Interdit." }));
    afficher(true);

    await userEvent.click(await screen.findByRole("button", MASQUER_PREMIER));
    await userEvent.click(fenetre().getByRole("button", { name: "Masquer" }));

    expect(
      await fenetre().findByText("Vous n'avez pas les droits nécessaires pour cette action."),
    ).toBeInTheDocument();
    expect(screen.getByText(PREMIER.content)).toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledTimes(2);
  });

  it("dit qu'un commentaire supprimé entre-temps n'est plus disponible, sans le message du serveur", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([PREMIER]))
      .mockResolvedValueOnce(reponse(404, { detail: "No Comment matches the given query." }))
      .mockResolvedValueOnce(reponsePage([]));
    afficher(true);

    await userEvent.click(await screen.findByRole("button", MASQUER_PREMIER));
    await userEvent.click(fenetre().getByRole("button", { name: "Masquer" }));

    expect(
      await screen.findByText(
        "Ce commentaire n'est plus disponible : il a été retiré ou supprimé entre-temps.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/No Comment matches/)).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await screen.findByText("Aucun commentaire pour l'instant.");
  });

  describe("réponse d'un masquage arrivée après la fermeture de sa fenêtre", () => {
    // Masque le premier, ferme sa fenêtre de force (le second Échap de Chrome), ouvre celle du second.
    async function ouvrirLeSecondPendantQueLePremierAttend() {
      const { promesse, livrer } = reponseDifferee();
      appelReseau
        .mockResolvedValueOnce(reponsePage([PREMIER, SECOND]))
        .mockReturnValueOnce(promesse)
        .mockResolvedValueOnce(reponsePage([SECOND]));
      afficher(true);

      await userEvent.click(await screen.findByRole("button", MASQUER_PREMIER));
      await userEvent.click(fenetre().getByRole("button", { name: "Masquer" }));
      const dialogue = screen.getByRole("dialog", { name: "Masquer le commentaire" });
      act(() => (dialogue as HTMLDialogElement).close());
      await userEvent.click(
        screen.getByRole("button", { name: "Masquer le commentaire de Marie Curie" }),
      );
      return livrer;
    }

    it("laisse ouverte la confirmation d'un autre commentaire", async () => {
      const livrer = await ouvrirLeSecondPendantQueLePremierAttend();

      await act(async () => livrer(reponse(200, { id: 1, is_hidden: true })));

      await waitFor(() => expect(screen.queryByText(PREMIER.content)).not.toBeInTheDocument());
      expect(fenetre().getByText(/Le commentaire de Marie Curie/)).toBeInTheDocument();
      expect(fenetre().getByRole("button", { name: "Masquer" })).toBeEnabled();
      expect(zoneDuMasquage()).toHaveAttribute("role", "status");
    });

    it("montre un refus au-dessus de la liste, pas dans la confirmation d'un autre", async () => {
      const livrer = await ouvrirLeSecondPendantQueLePremierAttend();
      const refus = "Vous n'avez pas les droits nécessaires pour cette action.";

      await act(async () => livrer(reponse(403, { detail: "Interdit." })));

      expect(await screen.findByText(refus)).toBeInTheDocument();
      expect(fenetre().queryByText(refus)).not.toBeInTheDocument();
      expect(fenetre().getByText(/Le commentaire de Marie Curie/)).toBeInTheDocument();
    });

    it("laisse le focus à qui écrit un commentaire", async () => {
      saveTokens(JETONS_VALIDES);
      const livrer = await ouvrirLeSecondPendantQueLePremierAttend();
      await userEvent.click(fenetre().getByRole("button", { name: "Annuler" }));
      await userEvent.type(screen.getByLabelText("Votre commentaire"), "En cours");

      await act(async () => livrer(reponse(200, { id: 1, is_hidden: true })));

      await waitFor(() => expect(screen.queryByText(PREMIER.content)).not.toBeInTheDocument());
      expect(screen.getByLabelText("Votre commentaire")).toHaveFocus();
    });
  });
});
