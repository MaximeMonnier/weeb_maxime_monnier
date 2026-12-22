import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import { ROUTES } from "../routes";
import { JETONS_VALIDES } from "../test/jetons";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  requeteEnvoyee,
} from "../test/reseau";
import { rangerLeCasEtLeStockage } from "../test/rendu";

// Chemin du lien que l'API envoie par email : le renommer casse les liens déjà partis.
const ROUTE = ROUTES.find((route) => route.path === "/reset-password");

async function afficherPage(adresse = "/reset-password?uid=x&token=y") {
  if (!ROUTE) throw new Error("/reset-password a quitté ROUTES : les liens envoyés par email sont morts.");
  render(
    <MemoryRouter initialEntries={[adresse]}>
      <Suspense>
        <Routes>
          <Route path={ROUTE.path} element={ROUTE.element} />
          <Route path="/login" element={<p>Page de connexion</p>} />
          <Route path="/forgot-password" element={<p>Page du mot de passe oublié</p>} />
        </Routes>
      </Suspense>
    </MemoryRouter>,
  );
  // La page se charge à la demande : on attend son contenu, quel que soit le cas testé.
  await screen.findAllByText(/Nouveau mot de passe|Ce lien est incomplet/);
}

async function remplirEtEnvoyer(nouveau: string, confirmation = nouveau) {
  await userEvent.type(screen.getByLabelText("Nouveau mot de passe"), nouveau);
  await userEvent.type(
    screen.getByLabelText("Confirmer le nouveau mot de passe"),
    confirmation,
  );
  await userEvent.click(screen.getByRole("button"));
}

beforeEach(couperLeReseau);

afterEach(rangerLeCasEtLeStockage);

describe("ResetPassword", () => {
  it("refuse un mot de passe sans majuscule ni chiffre sans appeler l'API", async () => {
    await afficherPage();

    await remplirEtEnvoyer("motdepasse");

    expect(appelReseau).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Nouveau mot de passe")).toHaveAccessibleDescription(
      "Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre.",
    );
  });

  it("refuse un nouveau mot de passe vide sans appeler l'API", async () => {
    await afficherPage();

    await userEvent.click(screen.getByRole("button"));

    expect(appelReseau).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Nouveau mot de passe")).toHaveAccessibleDescription(
      "Le mot de passe est requis",
    );
  });

  it("n'appelle pas l'API quand la confirmation diffère", async () => {
    await afficherPage();

    await remplirEtEnvoyer("NouveauSecret456", "NouveauSecret457");

    expect(appelReseau).not.toHaveBeenCalled();
    expect(
      screen.getByLabelText("Confirmer le nouveau mot de passe"),
    ).toHaveAccessibleDescription("Les mots de passe ne correspondent pas");
  });

  it("confirme le changement et mène à la connexion", async () => {
    appelReseau.mockResolvedValue(reponse(200, { detail: "ok" }));
    await afficherPage();

    await remplirEtEnvoyer("NouveauSecret456");

    // Le jeton ne part qu'une fois : le formulaire cède la place à la confirmation.
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Votre mot de passe est modifié.",
      ),
    );
    expect(screen.getByRole("status")).toHaveFocus();
    expect(screen.queryByLabelText("Nouveau mot de passe")).not.toBeInTheDocument();
    const { url, corps } = requeteEnvoyee();
    expect(url).toMatch(/\/auth\/password-reset\/confirm\/$/);
    expect(corps).toEqual({
      uid: "x",
      token: "y",
      new_password: "NouveauSecret456",
    });

    await userEvent.click(screen.getByRole("link", { name: "Se connecter" }));

    expect(await screen.findByText("Page de connexion")).toBeInTheDocument();
  });

  it("ferme la session du membre du lien, pas celle d'un autre", async () => {
    localStorage.setItem("access", JETONS_VALIDES.access);
    localStorage.setItem("refresh", JETONS_VALIDES.refresh);
    appelReseau.mockResolvedValue(reponse(200, { detail: "ok" }));
    const changerParLeLien = async (uid: string) => {
      await afficherPage(`/reset-password?uid=${uid}&token=y`);
      await remplirEtEnvoyer("NouveauSecret456");
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent("Votre mot de passe est modifié."),
      );
    };

    // `uid` est l'identifiant en base64 url : « Mg » désigne le membre 2, « MQ » le 1, connecté ici.
    await changerParLeLien("Mg");
    expect(localStorage.getItem("refresh")).toBe(JETONS_VALIDES.refresh);

    cleanup();
    await changerParLeLien("MQ");
    expect(localStorage.getItem("access")).toBeNull();
    expect(localStorage.getItem("refresh")).toBeNull();
  });

  it("bloque la saisie pendant l'envoi", async () => {
    appelReseau.mockReturnValue(new Promise(() => {}));
    await afficherPage();

    await remplirEtEnvoyer("NouveauSecret456");

    expect(screen.getByLabelText("Nouveau mot de passe")).toBeDisabled();
    expect(screen.getByLabelText("Confirmer le nouveau mot de passe")).toBeDisabled();
  });

  it("propose de demander un nouveau lien", async () => {
    await afficherPage();

    await userEvent.click(
      screen.getByRole("link", { name: "Demander un nouveau lien" }),
    );

    expect(await screen.findByText("Page du mot de passe oublié")).toBeInTheDocument();
  });

  it("annonce un lien mort sur un 400 sans refus du mot de passe", async () => {
    appelReseau.mockResolvedValue(reponse(400, { detail: "Lien invalide." }));
    await afficherPage();

    await remplirEtEnvoyer("NouveauSecret456");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ce lien est invalide ou a déjà servi. Demandez-en un nouveau.",
    );
  });

  it("garde le message du quota", async () => {
    const detail = "Trop de demandes. Réessayez dans 42 secondes.";
    appelReseau.mockResolvedValue(reponse(429, { detail }));
    await afficherPage();

    await remplirEtEnvoyer("NouveauSecret456");

    // Une panne ne s'annonce pas comme un lien mort : le délai restant se perdrait.
    expect(await screen.findByRole("alert")).toHaveTextContent(detail);
    expect(screen.getByRole("alert")).not.toHaveTextContent("Ce lien est invalide");
  });

  it("garde le refus sous le champ quand l'API refuse le mot de passe", async () => {
    appelReseau.mockResolvedValue(
      reponse(400, { new_password: ["Ce mot de passe est trop courant."] }),
    );
    await afficherPage();

    await remplirEtEnvoyer("NouveauSecret456");

    await waitFor(() =>
      expect(screen.getByLabelText("Nouveau mot de passe")).toHaveAccessibleDescription(
        "Ce mot de passe est trop courant.",
      ),
    );
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("annonce un lien incomplet sans uid ni jeton", async () => {
    await afficherPage("/reset-password");

    expect(screen.getByText(/Ce lien est incomplet/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "demande de réinitialisation" }),
    ).toHaveAttribute("href", "/forgot-password");
    expect(screen.queryByLabelText("Nouveau mot de passe")).not.toBeInTheDocument();
  });
});
