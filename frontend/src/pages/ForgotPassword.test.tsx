import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ForgotPassword from "./ForgotPassword";
import { ROUTES } from "../routes";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  requeteEnvoyee,
  retablirLeReseau,
} from "../test/reseau";

const EMAIL = "jean.dupont@exemple.fr";

const champEmail = () => screen.getByLabelText("Adresse email");
const boutonEnvoi = () =>
  screen.queryByRole("button", { name: "Réinitialiser mon mot de passe" });
const statut = () => screen.getByRole("status");

async function saisirEtEnvoyer() {
  render(<ForgotPassword />);
  await userEvent.type(champEmail(), EMAIL);
  await userEvent.click(boutonEnvoi()!);
}

beforeEach(couperLeReseau);

afterEach(() => {
  cleanup();
  retablirLeReseau();
});

describe("ForgotPassword", () => {
  it("reste servie à /forgot-password, que l'email d'avis d'inscription envoie", async () => {
    // Le renommer casserait les liens déjà partis, comme pour /reset-password.
    const route = ROUTES.find((r) => r.path === "/forgot-password");
    if (!route) throw new Error("/forgot-password a quitté ROUTES : les liens envoyés par email sont morts.");
    render(
      <MemoryRouter initialEntries={["/forgot-password"]}>
        <Suspense>
          <Routes>
            <Route path={route.path} element={route.element} />
          </Routes>
        </Suspense>
      </MemoryRouter>,
    );

    expect(await screen.findByLabelText("Adresse email")).toBeInTheDocument();
  });

  it("n'envoie que l'adresse saisie", async () => {
    appelReseau.mockResolvedValue(reponse(200, { detail: "ok" }));

    await saisirEtEnvoyer();

    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(1));
    expect(requeteEnvoyee()).toEqual({
      url: expect.stringMatching(/\/auth\/password-reset\/$/),
      methode: "POST",
      corps: { email: EMAIL },
    });
  });

  it("affiche mot pour mot la réponse de l'API et retire le formulaire", async () => {
    const detail =
      "Si un compte existe pour cet email, un lien de réinitialisation vient d'être envoyé.";
    appelReseau.mockResolvedValue(reponse(200, { detail }));

    await saisirEtEnvoyer();

    await waitFor(() => expect(statut().textContent).toBe(detail));
    expect(boutonEnvoi()).not.toBeInTheDocument();
  });

  it("donne le focus à la confirmation", async () => {
    appelReseau.mockResolvedValue(reponse(200, { detail: "ok" }));

    await saisirEtEnvoyer();

    // Le bouton d'envoi disparaît avec le formulaire : sans cela, le focus tombe sur la page.
    await waitFor(() => expect(statut()).toHaveFocus());
  });

  it("bloque la saisie pendant l'envoi", async () => {
    appelReseau.mockReturnValue(new Promise(() => {}));

    await saisirEtEnvoyer();

    expect(champEmail()).toBeDisabled();
  });

  it("refuse un email vide sans appeler l'API", async () => {
    render(<ForgotPassword />);

    await userEvent.click(boutonEnvoi()!);

    expect(champEmail()).toHaveAccessibleDescription("L'email est requis");
    expect(appelReseau).not.toHaveBeenCalled();
  });

  it("refuse un email sans point dans le domaine, que le navigateur accepte", async () => {
    render(<ForgotPassword />);

    await userEvent.type(champEmail(), "jean@exemple");
    await userEvent.click(boutonEnvoi()!);

    expect(champEmail()).toHaveAccessibleDescription("L'email n'est pas valide");
    expect(appelReseau).not.toHaveBeenCalled();
  });

  it("range sous l'email le refus que l'API lui adresse", async () => {
    const refus = "Saisissez une adresse e-mail valide.";
    appelReseau.mockResolvedValue(reponse(400, { email: [refus] }));

    await saisirEtEnvoyer();

    await waitFor(() => expect(champEmail()).toHaveAccessibleDescription(refus));
    expect(boutonEnvoi()).toBeInTheDocument();
  });
});
