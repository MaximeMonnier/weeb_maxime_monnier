import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import { ROUTES } from "../routes";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  requeteEnvoyee,
  retablirLeReseau,
} from "../test/reseau";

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

afterEach(() => {
  cleanup();
  retablirLeReseau();
});

describe("ResetPassword", () => {
  it("refuse un mot de passe sans majuscule ni chiffre sans appeler l'API", async () => {
    await afficherPage();

    await remplirEtEnvoyer("motdepasse");

    expect(appelReseau).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Nouveau mot de passe")).toHaveAccessibleDescription(
      "Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre",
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

  it("n'envoie que l'uid, le jeton et le mot de passe, puis renvoie à la connexion", async () => {
    appelReseau.mockResolvedValue(reponse(200, { detail: "ok" }));
    await afficherPage();

    await remplirEtEnvoyer("NouveauSecret456");

    const { url, corps } = requeteEnvoyee();
    expect(url).toMatch(/\/auth\/password-reset\/confirm\/$/);
    expect(corps).toEqual({
      uid: "x",
      token: "y",
      new_password: "NouveauSecret456",
    });
    expect(await screen.findByText("Page de connexion")).toBeInTheDocument();
  });

  it("annonce un lien mort sur un 400 sans refus du mot de passe", async () => {
    appelReseau.mockResolvedValue(reponse(400, { detail: "Lien invalide." }));
    await afficherPage();

    await remplirEtEnvoyer("NouveauSecret456");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ce lien est invalide ou a déjà servi. Demandez-en un nouveau.",
    );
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
