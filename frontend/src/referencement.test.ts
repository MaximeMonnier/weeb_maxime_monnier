// @vitest-environment node
import { describe, expect, it } from "vitest";

import sourceDuHtml from "../index.html?raw";
import sourceDesRobots from "../public/robots.txt?raw";
import sourceDuSitemap from "../public/sitemap.xml?raw";
import { routesDeLApp } from "./test/routes";

// En dur : fichiers statiques, aucune variable d'environnement n'y entre.
const ORIGINE = "https://weeb.kickster.fr";

describe("référencement", () => {
  it("décrit le site dans index.html", () => {
    expect(sourceDuHtml).toContain('name="description"');
    expect(sourceDuHtml).toContain('property="og:title"');
    expect(sourceDuHtml).toContain('property="og:description"');
    expect(sourceDuHtml).toContain(
      `property="og:image" content="${ORIGINE}/og-image.jpg"`,
    );
  });

  it("annonce les deux plans du site sur la même origine dans robots.txt", () => {
    const lignes = sourceDesRobots.split("\n").filter((l) => l.startsWith("Sitemap:"));

    expect(lignes).toEqual([
      `Sitemap: ${ORIGINE}/sitemap.xml`,
      `Sitemap: ${ORIGINE}/api/sitemap-articles.xml`,
    ]);
  });

  // `/admin/` n'est pas une route de l'application : le test des pages ne le voit pas.
  // `/api/` reste ouvert : le blog charge ses articles par là, un moteur qui l'ignore rend une page vide.
  it("écarte l'administration des moteurs dans robots.txt, pas l'API", () => {
    const lignes = sourceDesRobots.split("\n");

    const fermes = lignes
      .filter((ligne) => ligne.startsWith("Disallow:"))
      .map((ligne) => ligne.slice("Disallow:".length).trim());

    expect(fermes).toContain("/admin/");
    // `Disallow:` vide autorise tout ; `/api`, `/` ou `/a` fermeraient l'API.
    expect(fermes.filter((chemin) => chemin && "/api/".startsWith(chemin))).toEqual([]);
  });

  it("ne liste dans sitemap.xml que des pages de l'application, sur la même origine", () => {
    const adresses = [...sourceDuSitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      ([, adresse]) => adresse,
    );

    expect(adresses.length).toBeGreaterThan(0);
    for (const adresse of adresses) {
      expect(adresse.startsWith(ORIGINE)).toBe(true);
      const chemin = adresse.slice(ORIGINE.length);
      expect(routesDeLApp()).toContain(chemin);
    }
  });

  // Une page ni au plan du site ni écartée est un oubli : `/mes-articles` l'a été.
  it("range chaque page au plan du site ou hors des moteurs", () => {
    const auPlan = [...sourceDuSitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      ([, adresse]) => adresse.slice(ORIGINE.length),
    );
    const ecartees = sourceDesRobots
      .split("\n")
      .filter((ligne) => ligne.startsWith("Disallow: "))
      .map((ligne) => ligne.slice("Disallow: ".length));
    // Ouvertes à tous mais sans rien à faire référencer : formulaires de connexion.
    const SANS_INTERET = ["/login", "/forgot-password"];

    for (const chemin of routesDeLApp()) {
      expect(
        [...auPlan, ...ecartees, ...SANS_INTERET],
        `${chemin} n'est classée nulle part`,
      ).toContain(chemin);
    }
  });
});
