import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import type { Page } from "@playwright/test";

// Aucun repli : un identifiant écrit ici deviendrait un compte réel partout.
export function variableRequise(nom: string): string {
  const valeur = process.env[nom];
  if (!valeur) {
    throw new Error(
      `${nom} est absente : voir le README, § « Le parcours en navigateur ».`,
    );
  }
  return valeur;
}

// Le .env racine, pas frontend/.env : celui-ci existe sans les ports, le défaut passerait en silence.
// Seuls les ports s'y lisent : les identifiants ne viennent que du shell.
export function variableDuEnv(nom: string, defaut: string): string {
  try {
    const env = parseEnv(readFileSync(new URL("../../.env", import.meta.url), "utf8"));
    return env[nom] || defaut;
  } catch {
    return defaut;
  }
}

// Recherche partielle : le navigateur ajoute le « * » du `::after` au nom accessible.
export async function seConnecter(page: Page, email: string, motDePasse: string) {
  await page.goto("/login");
  await page.getByLabel("Adresse email").fill(email);
  await page.getByLabel("Mot de passe").fill(motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

export function jeton(page: Page, nom: string) {
  return page.evaluate((cle) => localStorage.getItem(cle), nom);
}
