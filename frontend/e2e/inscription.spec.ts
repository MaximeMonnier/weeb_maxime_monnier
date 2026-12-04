import { expect, test, type Page } from "@playwright/test";
import { seConnecter, variableDuEnv, variableRequise } from "./outils";

const ADMIN_EMAIL = variableRequise("E2E_EMAIL");
const ADMIN_MOT_DE_PASSE = variableRequise("E2E_PASSWORD");
const ADRESSE_DE_L_API = `http://127.0.0.1:${variableDuEnv("BACKEND_PORT_DEV", "8000")}`;

// L'API rend le même 201 à une adresse déjà prise : une adresse réutilisée n'aurait aucun compte à activer.
const NOUVEL_EMAIL = `parcours-${Date.now()}@weeb.local`;
const NOUVEAU_MOT_DE_PASSE = "Parcours-neuf-42";

async function activerDansLAdmin(page: Page, email: string) {
  await page.goto(`${ADRESSE_DE_L_API}/admin/login/`);
  await page.locator("#id_username").fill(ADMIN_EMAIL);
  await page.locator("#id_password").fill(ADMIN_MOT_DE_PASSE);
  await page.getByRole("button", { name: "Connexion" }).click();

  await page.goto(
    `${ADRESSE_DE_L_API}/admin/accounts/customuser/?q=${encodeURIComponent(email)}`,
  );
  await expect(page.getByRole("link", { name: email })).toBeVisible();
  await page.locator('input[name="form-0-is_active"]').check();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  // La case resterait cochée sur un formulaire renvoyé en erreur : seul le message prouve l'enregistrement.
  await expect(page.locator(".messagelist .success")).toBeVisible();
}

test.describe("Inscription", () => {
  test("le compte ne s'ouvre qu'une fois activé par un administrateur", async ({
    page,
  }) => {
    await page.goto("/subscribe");
    await page.getByLabel("Prénom").fill("Nouveau");
    await page.getByLabel(/^Nom/).fill("Membre");
    await page.getByLabel("Adresse email").fill(NOUVEL_EMAIL);
    await page.getByLabel(/^Mot de passe/).fill(NOUVEAU_MOT_DE_PASSE);
    await page.getByLabel(/^Confirmer le mot de passe/).fill(NOUVEAU_MOT_DE_PASSE);
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page.getByText("Inscription reçue.")).toBeVisible();

    await seConnecter(page, NOUVEL_EMAIL, NOUVEAU_MOT_DE_PASSE);
    await expect(page.getByRole("alert")).toContainText("Connexion impossible.");

    await activerDansLAdmin(page, NOUVEL_EMAIL);

    await seConnecter(page, NOUVEL_EMAIL, NOUVEAU_MOT_DE_PASSE);
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("button", { name: "Se déconnecter" })).toBeVisible();
  });
});
