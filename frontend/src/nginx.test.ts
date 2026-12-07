// @vitest-environment node
// Le `crypto` de jsdom n'a pas de `subtle` : le hash se calcule sous Node.
import { describe, expect, it } from "vitest";

import sourceDeNginx from "../nginx.conf?raw";
import sourceDesEntetes from "../securite.conf?raw";
import { SCRIPTS_EN_LIGNE } from "./test/scriptEnLigne";

async function hashCsp(script: string): Promise<string> {
  const empreinte = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(script),
  );
  return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(empreinte)))}'`;
}

const SANS_COMMENTAIRES = (source: string) => source.replace(/^\s*#.*$/gm, "");

const NGINX = SANS_COMMENTAIRES(sourceDeNginx);
const INCLUSION = "include /etc/nginx/securite.conf;";

const VALEUR_DE_CSP = NGINX.match(/set \$csp "([^"]+)";/)?.[1];

const ENTETES = SANS_COMMENTAIRES(sourceDesEntetes);

const ENTETES_CSP = [
  ...ENTETES.matchAll(
    /add_header Content-Security-Policy (\S+) always;/g,
  ),
].map(([, valeur]) => (valeur === "$csp" ? VALEUR_DE_CSP : valeur));

// Un `location` ne contient pas d'accolade imbriquée : `[^}]*` suffit.
const BLOCS_LOCATION = [...NGINX.matchAll(/location\s[^{]*\{([^}]*)\}/g)].map(
  ([, corps]) => corps,
);
const HORS_LOCATION = NGINX.replace(/location\s[^{]*\{[^}]*\}/g, "");

describe("nginx.conf", () => {
  it("autorise le script en ligne d'index.html par son hash", async () => {
    const hash = await hashCsp(SCRIPTS_EN_LIGNE[0]);

    for (const entete of ENTETES_CSP) {
      expect(entete).toContain(hash);
    }
  });

  // Un bloc avec ses propres `add_header` n'hérite plus de ceux du `server`.
  it("inclut securite.conf dans chaque bloc qui pose ses propres en-têtes", () => {
    const blocsAvecEntetes = BLOCS_LOCATION.filter((corps) =>
      corps.includes("add_header"),
    );

    // `location /` n'en pose aucun : moins de trois blocs, c'est que `[^}]*` a coupé un corps.
    expect(blocsAvecEntetes.length).toBeGreaterThanOrEqual(3);
    expect(HORS_LOCATION).toContain(INCLUSION);
    for (const corps of blocsAvecEntetes) {
      expect(corps).toContain(INCLUSION);
    }
  });

  // L'aperçu d'une image choisie est une adresse `blob:`.
  it("permet l'aperçu d'une image choisie", () => {
    for (const entete of ENTETES_CSP) {
      const imgSrc = entete
        ?.split(";")
        .map((directive) => directive.trim())
        .find((directive) => directive.startsWith("img-src "));

      expect(imgSrc?.split(" ")).toContain("blob:");
    }
  });

  // `always` poserait l'en-tête aussi sur un 404 : le navigateur garderait un an un fichier absent un instant.
  it("ne met jamais une erreur en cache", () => {
    const cachesLongs = [
      ...NGINX.matchAll(/add_header\s+Cache-Control\s+"[^"]*max-age=[^"]*"([^;]*);/g),
    ];

    expect(cachesLongs.length).toBeGreaterThanOrEqual(2);
    for (const [ligne, suite] of cachesLongs) {
      expect(suite, ligne).not.toContain("always");
    }
  });

  // Sans `^~`, une `location` à expression régulière supplanterait ces préfixes.
  it("les préfixes servis par nginx gardent leur bloc", () => {
    const blocsRegex = [...NGINX.matchAll(/location\s+~[^{]*\{([^}]*)\}/g)].map(
      ([, corps]) => corps,
    );

    expect(NGINX).toContain("location ^~ /assets/");
    expect(NGINX).toContain("location ^~ /static/");
    expect(blocsRegex.some((corps) => corps.includes("try_files $uri =404"))).toBe(
      true,
    );
  });

  // Sans ce cas, une expression muette rendrait les précédents verts.
  it("lit bien le script et les en-têtes qu'il prétend contrôler", () => {
    expect(SCRIPTS_EN_LIGNE).toHaveLength(1);
    expect(SCRIPTS_EN_LIGNE[0]).toContain('classList.add("dark")');
    for (const nom of [
      "X-Content-Type-Options",
      "X-Frame-Options",
      "Referrer-Policy",
      "Content-Security-Policy",
    ]) {
      expect(ENTETES).toContain(`add_header ${nom} `);
    }
    expect(ENTETES_CSP).toHaveLength(1);
    expect(VALEUR_DE_CSP).toContain("default-src 'self'");
    expect(BLOCS_LOCATION.length).toBeGreaterThan(0);
    expect(NGINX).not.toContain("add_header Content-Security-Policy");
  });
});
