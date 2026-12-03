// @vitest-environment node
import { describe, expect, it } from "vitest";

import sourceDuHtml from "../index.html?raw";
import sourceDeNginx from "../nginx.conf?raw";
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

  it("annonce le plan du site sur la même origine dans robots.txt", () => {
    const ligne = sourceDesRobots
      .split("\n")
      .find((l) => l.startsWith("Sitemap:"));

    expect(ligne).toBe(`Sitemap: ${ORIGINE}/sitemap.xml`);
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

  // Sans `^~`, une `location` à expression régulière supplanterait ces préfixes.
  it("les préfixes servis par nginx gardent leur bloc", () => {
    const nginx = sourceDeNginx.replace(/^\s*#.*$/gm, "");
    // Un `location` ne contient pas d'accolade imbriquée : `[^}]*` suffit.
    const blocsRegex = [...nginx.matchAll(/location\s+~[^{]*\{([^}]*)\}/g)].map(
      ([, corps]) => corps,
    );

    expect(nginx).toContain("location ^~ /assets/");
    expect(nginx).toContain("location ^~ /static/");
    expect(blocsRegex.some((corps) => corps.includes("try_files $uri =404"))).toBe(
      true,
    );
  });
});
