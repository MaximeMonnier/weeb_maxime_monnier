import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ChangePassword from "./ChangePassword";
import { logout } from "../lib/session";
import { saveTokens } from "../lib/tokens";
import { JETONS_RENOUVELES, JETONS_VALIDES, jetonFactice } from "../test/jetons";
import {
  appelReseau,
  couperLeReseau,
  dernierAppel,
  reponse,
  reponseDifferee,
  requeteEnvoyee,
} from "../test/reseau";
import { rangerLeCasEtLeStockage } from "../test/rendu";

function afficherPage() {
  render(
    <MemoryRouter>
      <ChangePassword />
    </MemoryRouter>,
  );
}

async function remplirEtEnvoyer(actuel: string, nouveau: string, confirmation = nouveau) {
  await userEvent.type(screen.getByLabelText("Mot de passe actuel"), actuel);
  await userEvent.type(screen.getByLabelText("Nouveau mot de passe"), nouveau);
  await userEvent.type(
    screen.getByLabelText("Confirmer le nouveau mot de passe"),
    confirmation,
  );
  await userEvent.click(screen.getByRole("button"));
}

beforeEach(couperLeReseau);

afterEach(rangerLeCasEtLeStockage);

describe("ChangePassword : visiteur", () => {
  it("renvoie à la connexion sans afficher le formulaire", () => {
    afficherPage();

    expect(screen.queryByLabelText("Mot de passe actuel")).toBeNull();
    expect(screen.getByRole("link", { name: "Connectez-vous" })).toHaveAttribute(
      "href",
      "/login",
    );
  });
});

describe("ChangePassword : membre connecté", () => {
  beforeEach(() => {
    localStorage.setItem("access", JETONS_VALIDES.access);
    localStorage.setItem("refresh", JETONS_VALIDES.refresh);
  });

  it("garde la session en posant les jetons neufs que l'API rend", async () => {
    appelReseau.mockResolvedValue(reponse(200, JETONS_RENOUVELES));
    afficherPage();

    await remplirEtEnvoyer("AncienSecret123", "NouveauSecret456");

    const { url, corps } = requeteEnvoyee();
    const { entetes } = dernierAppel();
    expect(url).toMatch(/\/auth\/password-change\/$/);
    expect(entetes.Authorization).toBe(`Bearer ${JETONS_VALIDES.access}`);
    expect(corps).toEqual({
      current_password: "AncienSecret123",
      new_password: "NouveauSecret456",
    });
    expect(localStorage.getItem("access")).toBe(JETONS_RENOUVELES.access);
    expect(localStorage.getItem("refresh")).toBe(JETONS_RENOUVELES.refresh);
    expect(screen.getByRole("status")).toHaveTextContent("mot de passe est modifié");
  });

  it("bloque la saisie pendant l'envoi", async () => {
    appelReseau.mockReturnValue(new Promise(() => {}));
    afficherPage();

    await remplirEtEnvoyer("AncienSecret123", "NouveauSecret456");

    expect(screen.getByLabelText("Mot de passe actuel")).toBeDisabled();
    expect(screen.getByLabelText("Nouveau mot de passe")).toBeDisabled();
    expect(screen.getByLabelText("Confirmer le nouveau mot de passe")).toBeDisabled();
  });

  it("ne reconnecte pas qui s'est déconnecté pendant l'envoi", async () => {
    const { promesse, livrer } = reponseDifferee();
    const neuve = reponse(200, JETONS_RENOUVELES);
    appelReseau.mockImplementation((url: string) =>
      url.endsWith("/auth/password-change/")
        ? promesse
        : Promise.resolve(reponse(200)),
    );
    afficherPage();

    await remplirEtEnvoyer("AncienSecret123", "NouveauSecret456");
    await act(() => logout());
    livrer(neuve);
    await waitFor(() => expect(neuve.json).toHaveBeenCalled());
    await act(async () => {});

    expect(localStorage.getItem("access")).toBeNull();
    expect(localStorage.getItem("refresh")).toBeNull();
    // Le formulaire est parti avec la session : la confirmation, elle, reste à lire.
    expect(screen.queryByLabelText("Mot de passe actuel")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("mot de passe est modifié");
    expect(screen.getByRole("status")).toHaveFocus();
  });

  it("ne remplace pas la session d'un autre membre", async () => {
    const autre = jetonFactice({ membre: "2" });
    const { promesse, livrer } = reponseDifferee();
    const neuve = reponse(200, JETONS_RENOUVELES);
    appelReseau.mockReturnValue(promesse);
    afficherPage();

    await remplirEtEnvoyer("AncienSecret123", "NouveauSecret456");
    act(() => saveTokens({ access: autre, refresh: autre }));
    livrer(neuve);
    await waitFor(() => expect(neuve.json).toHaveBeenCalled());
    await act(async () => {});

    expect(localStorage.getItem("access")).toBe(autre);
    expect(localStorage.getItem("refresh")).toBe(autre);
  });

  it("dit que rien n'a changé quand la session expire", async () => {
    // Le 401 de l'API, puis le renouvellement refusé : la session se ferme sous le formulaire.
    appelReseau.mockResolvedValue(reponse(401, { detail: "Jeton expiré." }));
    afficherPage();

    await remplirEtEnvoyer("AncienSecret123", "NouveauSecret456");

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Votre session a expiré : votre mot de passe n'a pas été changé. Reconnectez-vous, puis recommencez.",
      ),
    );
    expect(screen.getByRole("alert")).toHaveFocus();
    expect(screen.queryByLabelText("Mot de passe actuel")).toBeNull();
    expect(screen.getByRole("link", { name: "Connectez-vous" })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("range le refus du mot de passe actuel sous son champ", async () => {
    appelReseau.mockResolvedValue(
      reponse(400, { current_password: ["Le mot de passe actuel est incorrect."] }),
    );
    afficherPage();

    await remplirEtEnvoyer("MauvaisSecret789", "NouveauSecret456");

    expect(screen.getByLabelText("Mot de passe actuel")).toHaveAccessibleDescription(
      "Le mot de passe actuel est incorrect.",
    );
    expect(localStorage.getItem("refresh")).toBe(JETONS_VALIDES.refresh);
  });

  it("range sous son champ le refus du nouveau mot de passe", async () => {
    appelReseau.mockResolvedValue(
      reponse(400, { new_password: ["Ce mot de passe est trop courant."] }),
    );
    afficherPage();

    await remplirEtEnvoyer("AncienSecret123", "NouveauSecret456");

    await waitFor(() =>
      expect(screen.getByLabelText("Nouveau mot de passe")).toHaveAccessibleDescription(
        "Ce mot de passe est trop courant.",
      ),
    );
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(localStorage.getItem("refresh")).toBe(JETONS_VALIDES.refresh);
  });

  it("refuse un mot de passe sans majuscule ni chiffre sans appeler l'API", async () => {
    afficherPage();

    await remplirEtEnvoyer("AncienSecret123", "motdepasse");

    expect(appelReseau).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Nouveau mot de passe")).toHaveAccessibleDescription(
      "Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre.",
    );
  });

  it("refuse un nouveau mot de passe vide sans appeler l'API", async () => {
    afficherPage();

    await userEvent.type(screen.getByLabelText("Mot de passe actuel"), "AncienSecret123");
    await userEvent.click(screen.getByRole("button"));

    expect(appelReseau).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Nouveau mot de passe")).toHaveAccessibleDescription(
      "Le mot de passe est requis",
    );
  });

  it("n'appelle pas l'API quand la confirmation diffère", async () => {
    afficherPage();

    await remplirEtEnvoyer("AncienSecret123", "NouveauSecret456", "NouveauSecret457");

    expect(appelReseau).not.toHaveBeenCalled();
    expect(
      screen.getByLabelText("Confirmer le nouveau mot de passe"),
    ).toHaveAccessibleDescription("Les mots de passe ne correspondent pas");
  });
});
