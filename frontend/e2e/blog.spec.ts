import { expect, test, type Locator, type Page } from "@playwright/test";
import { seConnecter, variableRequise } from "./outils";

const EMAIL = variableRequise("E2E_EMAIL");
const MOT_DE_PASSE = variableRequise("E2E_PASSWORD");

function lienVers(page: Page, titre: string) {
  return page.getByRole("link", { name: titre, exact: true });
}

// Une absence se lit sur une liste chargée : vide, elle passerait avant la réponse de l'API.
async function attendreLaListe(page: Page) {
  await expect(page.getByRole("article").first()).toBeVisible();
}

async function enregistrerLaModification(
  page: Page,
  modifier: (fenetre: Locator) => Promise<void>,
) {
  await page.getByRole("button", { name: "Modifier", exact: true }).click();
  const fenetre = page.getByRole("dialog", { name: "Modifier l'article" });
  await modifier(fenetre);
  await fenetre.getByRole("button", { name: "Enregistrer les modifications" }).click();
  await expect(fenetre).toBeHidden();
}

test.describe("Blog", () => {
  test("mène un article du brouillon à la suppression", async ({ page }) => {
    // Unique à chaque passage : la base de dev garde les articles des passages précédents.
    const titre = `Parcours ${Date.now()}`;
    const titreModifie = `${titre} modifié`;

    await seConnecter(page, EMAIL, MOT_DE_PASSE);
    await expect(page).toHaveURL("/");
    await page.goto("/blog");

    await page.getByRole("button", { name: "Créer un article" }).click();
    const creation = page.getByRole("dialog", { name: "Nouvel article" });
    await creation.getByLabel("Titre de l'article").fill(titre);
    await creation
      .getByLabel("Description de votre article")
      .fill("Un article écrit par le parcours en navigateur.");
    await creation.getByLabel("Enregistrer comme brouillon").check();
    await creation.getByRole("button", { name: "Publier l'article" }).click();
    await expect(page.getByText("Brouillon enregistré")).toBeVisible();
    // Rechargée : après un brouillon, la page garde la liste d'avant la création.
    await page.goto("/blog");
    await attendreLaListe(page);
    await expect(lienVers(page, titre)).toHaveCount(0);

    await page.goto("/mes-articles");
    const carte = page.getByRole("article").filter({ has: lienVers(page, titre) });
    await expect(carte.getByText("Brouillon", { exact: true })).toBeVisible();
    await lienVers(page, titre).click();
    await expect(page.getByRole("heading", { level: 1, name: titre })).toBeVisible();
    const adresseDuDetail = page.url();

    await enregistrerLaModification(page, (fenetre) =>
      fenetre.getByLabel("Enregistrer comme brouillon").uncheck(),
    );
    await page.goto("/blog");
    await expect(lienVers(page, titre)).toBeVisible();

    await page.goto(adresseDuDetail);
    await enregistrerLaModification(page, (fenetre) =>
      fenetre.getByLabel("Titre de l'article").fill(titreModifie),
    );
    await expect(page.getByRole("heading", { level: 1, name: titreModifie })).toBeVisible();

    await page.getByRole("button", { name: "Supprimer", exact: true }).click();
    await page
      .getByRole("dialog", { name: "Supprimer l'article" })
      .getByRole("button", { name: "Supprimer", exact: true })
      .click();
    await expect(page).toHaveURL("/blog");
    await attendreLaListe(page);
    await expect(lienVers(page, titreModifie)).toHaveCount(0);
  });

  test("trouve un article par la recherche puis par sa catégorie", async ({ page }) => {
    await page.goto("/blog");

    await page.getByRole("searchbox", { name: "Rechercher un article" }).fill("formulaires");
    await page.getByRole("button", { name: "Rechercher", exact: true }).click();
    await expect(page).toHaveURL(/[?&]q=formulaires/);
    await expect(lienVers(page, "Premiers pas : les formulaires")).toBeVisible();

    // Sans la recherche : les articles sur les formulaires sont tous en Qualité, le filtre n'aurait rien à écarter.
    await page.goto("/blog");
    await page
      .getByRole("navigation", { name: "Catégories" })
      .getByRole("link", { name: "Qualité", exact: true })
      .click();
    await expect(page).toHaveURL(/[?&]category=qualite/);
    await expect(lienVers(page, "Premiers pas : les tests automatisés")).toBeVisible();
    await expect(lienVers(page, "Retour d'expérience : le mode sombre")).toHaveCount(0);
    const cartes = await page.getByRole("article").all();
    for (const carte of cartes) {
      await expect(carte.getByRole("link", { name: "Qualité", exact: true })).toBeVisible();
    }
  });
});
