import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import FormCommentaire from "./FormCommentaire";
import { cheminDOrigine } from "../../../lib/navigation";
import { saveTokens } from "../../../lib/tokens";
import { commentaire } from "../../../test/commentaires";
import { JETONS_VALIDES } from "../../../test/jetons";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  reponseDifferee,
  requeteEnvoyee,
  retablirLeReseau,
} from "../../../test/reseau";

// Montre où la connexion renverrait le visiteur.
function PageConnexion() {
  return <p>Retour vers {cheminDOrigine(useLocation().state)}</p>;
}

const PUBLIE = commentaire({ id: 9, content: "Bel article." });

function afficherFormulaire() {
  const onCree = vi.fn();
  render(
    <MemoryRouter initialEntries={["/articles/7"]}>
      <Routes>
        <Route
          path="/articles/7"
          element={<FormCommentaire articleId={7} onCree={onCree} />}
        />
        <Route path="/login" element={<PageConnexion />} />
      </Routes>
    </MemoryRouter>,
  );
  return onCree;
}

const champ = () => screen.getByLabelText("Votre commentaire");
const publier = () => screen.getByRole("button", { name: "Publier le commentaire" });

async function ecrireEtPublier(texte: string) {
  await userEvent.type(champ(), texte);
  await userEvent.click(publier());
}

beforeEach(couperLeReseau);

afterEach(() => {
  cleanup();
  localStorage.clear();
  retablirLeReseau();
});

describe("FormCommentaire — visiteur", () => {
  it("invite à se connecter, sans champ ni bouton", () => {
    afficherFormulaire();

    expect(screen.getByRole("link", { name: "Connectez-vous pour commenter" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.queryByLabelText("Votre commentaire")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("ramène à l'article après la connexion", async () => {
    afficherFormulaire();

    await userEvent.click(
      screen.getByRole("link", { name: "Connectez-vous pour commenter" }),
    );

    expect(screen.getByText("Retour vers /articles/7")).toBeInTheDocument();
  });
});

describe("FormCommentaire — membre", () => {
  beforeEach(() => saveTokens(JETONS_VALIDES));

  it("envoie le seul texte à l'article, rend le commentaire publié à la liste et vide le champ", async () => {
    appelReseau.mockResolvedValue(reponse(201, PUBLIE));
    const onCree = afficherFormulaire();

    await ecrireEtPublier("Bel article.");

    await waitFor(() => expect(onCree).toHaveBeenCalledWith(PUBLIE));
    expect(requeteEnvoyee()).toEqual({
      url: expect.stringMatching(/\/articles\/7\/comments\/$/),
      methode: "POST",
      corps: { content: "Bel article." },
    });
    expect(champ()).toHaveValue("");
  });

  it("confirme la publication, puis retire la confirmation à la frappe suivante", async () => {
    appelReseau.mockResolvedValue(reponse(201, PUBLIE));
    afficherFormulaire();

    await ecrireEtPublier("Bel article.");

    expect(await screen.findByRole("status")).toHaveTextContent("Votre commentaire est publié.");

    await userEvent.type(champ(), "x");

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("bloque la saisie pendant l'envoi", async () => {
    appelReseau.mockReturnValue(new Promise(() => {}));
    afficherFormulaire();

    await ecrireEtPublier("Bel article.");

    expect(champ()).toBeDisabled();
  });

  it("refuse un caractère avant tout appel", async () => {
    const onCree = afficherFormulaire();

    await ecrireEtPublier("x");

    expect(
      screen.getByText("Le commentaire doit contenir au moins 2 caractères"),
    ).toBeInTheDocument();
    expect(appelReseau).not.toHaveBeenCalled();
    expect(onCree).not.toHaveBeenCalled();
  });

  it("annonce une session finie sur un 401 et garde le texte", async () => {
    // Envoi, renouvellement puis nouvel essai : trois 401, et les jetons sont retirés en route.
    appelReseau.mockResolvedValue(reponse(401, { detail: "Token invalide" }));
    const onCree = afficherFormulaire();

    await ecrireEtPublier("Bel article.");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Votre session a expiré. Copiez votre commentaire avant de vous reconnecter : il ne sera pas conservé.",
    );
    expect(champ()).toHaveValue("Bel article.");
    expect(localStorage.getItem("refresh")).toBeNull();
    expect(onCree).not.toHaveBeenCalled();
  });

  it("dit en français que l'article a été retiré ou supprimé et garde le texte", async () => {
    appelReseau.mockResolvedValue(
      reponse(404, { detail: "No Article matches the given query." }),
    );
    const onCree = afficherFormulaire();

    await ecrireEtPublier("Bel article.");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Cet article n'est plus disponible : il a été retiré ou supprimé entre-temps.",
    );
    expect(champ()).toHaveValue("Bel article.");
    expect(onCree).not.toHaveBeenCalled();
  });

  it("garde le champ, sans lien de connexion, tant que le dernier refus n'est pas arrivé", async () => {
    const refus = reponse(401, { detail: "Token invalide" });
    const { promesse, livrer } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(refus)
      .mockResolvedValueOnce(refus)
      .mockReturnValueOnce(promesse);
    afficherFormulaire();

    await ecrireEtPublier("Bel article.");

    // Les jetons sont déjà retirés, le troisième appel est encore en vol.
    await waitFor(() => expect(localStorage.getItem("refresh")).toBeNull());
    expect(champ()).toHaveValue("Bel article.");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();

    livrer(refus);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});
