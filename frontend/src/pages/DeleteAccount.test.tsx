import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import DeleteAccount from "./DeleteAccount";
import { JETONS_VALIDES } from "../test/jetons";
import {
  appelReseau,
  couperLeReseau,
  dernierAppel,
  reponse,
  requeteEnvoyee,
  retablirLeReseau,
} from "../test/reseau";

function afficherPage() {
  render(
    <MemoryRouter initialEntries={["/delete-account"]}>
      <Routes>
        <Route path="/delete-account" element={<DeleteAccount />} />
        <Route path="/" element={<p>Page d'accueil</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function confirmerAvec(motDePasse: string) {
  await userEvent.type(screen.getByLabelText("Mot de passe"), motDePasse);
  await userEvent.click(screen.getByRole("button"));
}

beforeEach(couperLeReseau);

afterEach(() => {
  cleanup();
  retablirLeReseau();
  localStorage.clear();
});

describe("DeleteAccount — visiteur", () => {
  it("renvoie à la connexion sans afficher le formulaire", () => {
    afficherPage();

    expect(screen.queryByLabelText("Mot de passe")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link", { name: "Connectez-vous" })).toHaveAttribute(
      "href",
      "/login",
    );
  });
});

describe("DeleteAccount — membre connecté", () => {
  beforeEach(() => {
    localStorage.setItem("access", JETONS_VALIDES.access);
    localStorage.setItem("refresh", JETONS_VALIDES.refresh);
  });

  it("prévient que la suppression emporte les articles et les commentaires", () => {
    afficherPage();

    const avertissement = screen.getByText(/articles que vous avez publiés/);
    expect(avertissement).toHaveTextContent("définitive");
    expect(avertissement).toHaveTextContent("vos commentaires");
  });

  it("confirme la suppression", async () => {
    appelReseau.mockResolvedValue(reponse(204));
    afficherPage();

    await confirmerAvec("BonSecret123");

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Votre compte est supprimé, avec vos articles et vos commentaires.",
      ),
    );
    expect(screen.getByRole("status")).toHaveFocus();
    expect(screen.queryByLabelText("Mot de passe")).toBeNull();
    expect(screen.queryByText(/réservée aux membres/)).toBeNull();
    const { url, methode, corps } = requeteEnvoyee();
    const { entetes } = dernierAppel();
    expect(url).toMatch(/\/auth\/account\/$/);
    expect(methode).toBe("DELETE");
    expect(entetes.Authorization).toBe(`Bearer ${JETONS_VALIDES.access}`);
    expect(corps).toEqual({ password: "BonSecret123" });
    expect(localStorage.getItem("access")).toBeNull();
    expect(localStorage.getItem("refresh")).toBeNull();

    await userEvent.click(screen.getByRole("link", { name: "Retour à l'accueil" }));

    expect(await screen.findByText("Page d'accueil")).toBeInTheDocument();
  });

  it("bloque la saisie pendant l'envoi", async () => {
    appelReseau.mockReturnValue(new Promise(() => {}));
    afficherPage();

    await confirmerAvec("BonSecret123");

    expect(screen.getByLabelText("Mot de passe")).toBeDisabled();
  });

  it("ne dit rien du compte quand la session expire, seulement de la demande", async () => {
    // Le 401 de l'API, puis le renouvellement refusé : la session se ferme sous le formulaire.
    appelReseau.mockResolvedValue(reponse(401, { detail: "Jeton expiré." }));
    afficherPage();

    await confirmerAvec("BonSecret123");

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Votre session a expiré : cette demande n'a pas été traitée. Reconnectez-vous pour vérifier votre compte.",
      ),
    );
    expect(screen.getByRole("alert")).toHaveFocus();
    expect(screen.queryByLabelText("Mot de passe")).toBeNull();
    expect(screen.getByRole("link", { name: "Connectez-vous" })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("range le refus du mot de passe sous son champ et garde la session", async () => {
    appelReseau.mockResolvedValue(
      reponse(400, { password: ["Le mot de passe est incorrect."] }),
    );
    afficherPage();

    await confirmerAvec("MauvaisSecret789");

    expect(screen.getByLabelText("Mot de passe")).toHaveAccessibleDescription(
      "Le mot de passe est incorrect.",
    );
    expect(localStorage.getItem("access")).toBe(JETONS_VALIDES.access);
    expect(localStorage.getItem("refresh")).toBe(JETONS_VALIDES.refresh);
  });

  it("n'appelle pas l'API sans mot de passe", async () => {
    afficherPage();

    await userEvent.click(screen.getByRole("button"));

    expect(appelReseau).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Mot de passe")).toHaveAccessibleDescription(
      "Le mot de passe est requis",
    );
  });
});
