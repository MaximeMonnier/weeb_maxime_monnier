import { expect, test } from "@playwright/test";
import { jeton, seConnecter, variableRequise } from "./outils";

const EMAIL = variableRequise("E2E_EMAIL");
const MOT_DE_PASSE = variableRequise("E2E_PASSWORD");

test.describe("Connexion", () => {
  test("mène à l'accueil et garde les deux jetons", async ({ page }) => {
    await seConnecter(page, EMAIL, MOT_DE_PASSE);

    await expect(page).toHaveURL("/");
    expect(await jeton(page, "access")).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(await jeton(page, "refresh")).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
  });

  test("refuse un mot de passe faux sans rien stocker", async ({ page }) => {
    await seConnecter(page, EMAIL, "mot-de-passe-faux-42");

    // Libellé du 401 : une pile arrêtée donnerait « injoignable » et ferait tomber le cas.
    await expect(page.getByRole("alert")).toContainText("Connexion impossible.");
    await expect(page).toHaveURL("/login");
    expect(await jeton(page, "access")).toBeNull();
    expect(await jeton(page, "refresh")).toBeNull();
  });
});

test.describe("Déconnexion", () => {
  test("révoque la session et rend le menu d'un visiteur", async ({ page }) => {
    await seConnecter(page, EMAIL, MOT_DE_PASSE);
    await expect(page).toHaveURL("/");
    await page.goto("/blog");
    const refresh = await jeton(page, "refresh");

    const reponseLogout = page.waitForResponse(
      (r) => r.url().endsWith("/auth/logout/") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Se déconnecter" }).click();
    const logout = await reponseLogout;

    expect(logout.status()).toBe(200);
    await expect(page).toHaveURL("/");
    // Dans l'en-tête : le pied de page sert le même lien, Playwright refuse deux résultats.
    await expect(
      page
        .getByRole("navigation", { name: "Navigation principale" })
        .getByRole("link", { name: "Se connecter" }),
    ).toBeVisible();
    expect(await jeton(page, "access")).toBeNull();
    expect(await jeton(page, "refresh")).toBeNull();

    // L'API doit aussi refuser le refresh ; son adresse vient de l'appel du front.
    const renouvellement = await page.request.post(
      logout.url().replace(/logout\/$/, "login/refresh/"),
      { data: { refresh } },
    );
    expect(renouvellement.status()).toBe(401);
  });
});
