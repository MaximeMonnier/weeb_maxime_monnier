import { describe, expect, it } from "vitest";

import { blocDe, couleursDe, sourceDuCss } from "./test/css";

// `.dark` n'est posée par aucun `className` : c'est le script d'index.html, hors de `src/`.
import { SCRIPTS_EN_LIGNE } from "./test/scriptEnLigne";

const SOURCES = import.meta.glob<string>("./**/*.{ts,tsx}", {
  query: "?raw",
  eager: true,
  import: "default",
});

// Tout `.nom` d'index.css compte, commentaires compris : un `fichier.ext` y serait une classe.
const CLASSES_MAISON = new Set(
  [...sourceDuCss.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(([, nom]) => nom),
);

function chainesDe(source: string): string[] {
  // Pas d'expression régulière : l'apostrophe de `alt="Vue d'une…"` avalerait la ligne.
  const chaines: string[] = [];
  let i = 0;

  while (i < source.length) {
    // Commentaires sautés : leurs apostrophes ouvriraient des chaînes.
    if (source[i] === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
      continue;
    }
    if (source[i] === "/" && source[i + 1] === "*") {
      const fin = source.indexOf("*/", i + 2);
      if (fin === -1) break;
      i = fin + 2;
      continue;
    }

    const guillemet = source[i];
    if (guillemet !== '"' && guillemet !== "'" && guillemet !== "`") {
      i += 1;
      continue;
    }

    const debut = i + 1;
    let j = debut;
    let contenu = "";
    let fermee = false;
    while (j < source.length) {
      if (source[j] === guillemet) {
        fermee = true;
        break;
      }
      if (source[j] === "\n" && guillemet !== "`") break;
      if (source[j] === "\\") j += 1;
      contenu += source[j];
      j += 1;
    }

    // Apostrophe de prose JSX (« L'équipe ») : on repart du caractère suivant.
    if (!fermee) {
      i = debut;
      continue;
    }

    chaines.push(contenu);
    i = j + 1;
  }

  return chaines;
}

function jetonsDe(source: string): string[] {
  // Coupe aussi aux guillemets, sinon une classe dans un `${}` garderait les siens.
  return chainesDe(source).flatMap((chaine) => chaine.split(/[\s"'`]+/));
}

function utilitaireDe(jeton: string): string | null {
  // Dernier deux-points hors crochets : Tailwind en met dedans (`[&>svg]:h-4`).
  let profondeur = 0;
  let coupe = -1;
  for (let i = 0; i < jeton.length; i += 1) {
    if (jeton[i] === "[") profondeur += 1;
    else if (jeton[i] === "]") profondeur -= 1;
    else if (jeton[i] === ":" && profondeur === 0) coupe = i;
  }
  if (coupe === -1) return null;

  const utilitaire = jeton
    .slice(coupe + 1)
    .replace(/!$/, "")
    .replace(/\/[^/]*$/, "");
  return /^[a-z][a-z0-9-]*$/.test(utilitaire) ? utilitaire : null;
}

function variantesDe(source: string) {
  return jetonsDe(source)
    .map((jeton) => ({ jeton, utilitaire: utilitaireDe(jeton) }))
    .filter((v): v is { jeton: string; utilitaire: string } =>
      Boolean(v.utilitaire),
    );
}

// Seuls les scripts d'index.html sont lus : ailleurs, `//` y ouvre une URL et non un commentaire.
const JETONS_DU_HTML = SCRIPTS_EN_LIGNE.flatMap(jetonsDe);

const FICHIERS = Object.entries(SOURCES).filter(
  ([chemin]) => !/\.test\.tsx?$/.test(chemin),
);

const VARIANTES = FICHIERS.flatMap(([chemin, source]) =>
  variantesDe(source).map((v) => ({ chemin, ...v })),
);

const CLASSES_POSEES = new Set([
  ...FICHIERS.flatMap(([, source]) => jetonsDe(source)),
  ...JETONS_DU_HTML,
]);

describe("index.css", () => {
  // Tailwind v4 ne produit aucune variante sur une classe écrite à la main.
  it("ne laisse aucune variante posée sur une classe écrite à la main", () => {
    const fautifs = VARIANTES.filter(({ utilitaire }) =>
      CLASSES_MAISON.has(utilitaire),
    ).map(({ chemin, jeton }) => `${chemin} → ${jeton}`);

    expect(fautifs).toEqual([]);
  });

  it("ne garde aucune classe sans lecteur", () => {
    const orphelines = [...CLASSES_MAISON].filter(
      (nom) => !CLASSES_POSEES.has(nom),
    );

    expect(orphelines).toEqual([]);
  });

  it("fige l'animation de la bande quand elle est en pause", () => {
    expect(blocDe(".en-pause .marquee-group")).toContain(
      "animation-play-state: paused",
    );
  });

  it("replie le bandeau quand les animations sont réduites", () => {
    // `blocDe` s'arrête à la première accolade : la requête se lit jusqu'à la fin du fichier.
    const reduit = sourceDuCss.slice(
      sourceDuCss.indexOf("@media (prefers-reduced-motion: reduce)"),
    );

    expect(reduit).toMatch(
      /\.marquee-group \{\s*animation: none;\s*flex-shrink: 1;\s*flex-wrap: wrap;/,
    );
    expect(reduit).toMatch(
      /\.marquee-group \+ \.marquee-group \{\s*display: none;/,
    );
  });

  // Boutons et champs n'ont pas d'autre contour que la règle globale.
  it("garde le contour de focus des champs", () => {
    expect(blocDe("*:focus-visible")).toContain(
      "outline: 2px solid var(--color-accent)",
    );
    expect(blocDe(".form-input")).not.toContain("outline");
    expect(blocDe(".form-input:focus")).not.toContain("outline");
  });

  // Sans ce cas, une glob muette rendrait les précédents verts.
  it("lit bien les sources qu'il prétend contrôler", () => {
    expect(CLASSES_MAISON).toContain("nav-link");
    expect(FICHIERS.length).toBeGreaterThan(40);
    expect(VARIANTES.map(({ jeton }) => jeton)).toContain("hover:underline");
    expect(JETONS_DU_HTML).toContain("dark");
  });
});

describe("thème de index.css", () => {
  it("dit au navigateur que le thème est sombre", () => {
    expect(blocDe(".dark")).toContain("color-scheme: dark");
  });

  it("redéfinie sous .dark : chaque couleur du @theme", () => {
    const sombres = new Set(couleursDe(blocDe(".dark")));
    const absentes = couleursDe(blocDe("@theme")).filter(
      (nom) => !sombres.has(nom),
    );

    expect(absentes).toEqual([]);
  });

  it("prose-theme : chaque couleur de la typographie et des ombres lit une variable du @theme", () => {
    const attendues = [
      "body", "headings", "lead", "links", "bold", "counters", "bullets", "hr",
      "quotes", "quote-borders", "captions", "kbd", "kbd-shadows", "code",
      "pre-code", "pre-bg", "th-borders", "td-borders",
    ].map((nom) => `--tw-prose-${nom}`);
    const bloc = blocDe("@utility prose-theme");
    const declarations = [...bloc.matchAll(/(--tw-prose-[\w-]+):\s*([^;]+);/g)];
    const theme = new Set(couleursDe(blocDe("@theme")));
    const ombres = [
      ...blocDe("@theme").matchAll(/(--shadow-[\w-]+):\s*([^;]+);/g),
    ];

    expect(declarations.map(([, nom]) => nom).sort()).toEqual(
      [...attendues].sort(),
    );
    expect(ombres.length).toBeGreaterThan(0);
    // Une ombre porte en plus ses mesures (`0 0 0 3px`) : seules elles sont tolérées.
    const MESURES = /-?\d+(\.\d+)?(px)?/g;
    // Coupée par un retour à la ligne, la dernière mesure passerait pour la couleur chez Tailwind.
    for (const [, nom, valeur] of ombres) {
      expect(valeur, nom).not.toContain("\n");
    }
    for (const [, nom, valeur] of [...declarations, ...ombres]) {
      // Une couleur écrite en dur ne suivrait pas le mode sombre.
      expect(valeur, nom).toMatch(/var\(--color-[\w-]+\)/);
      const sansCouleurs = valeur
        .replace(/var\(--color-[\w-]+\)/g, "")
        .replace(/color-mix\(in oklab,\s*\d+%,\s*transparent\)/g, "");
      const reste = (
        nom.startsWith("--shadow-")
          ? sansCouleurs.replace(MESURES, "")
          : sansCouleurs
      ).trim();
      expect(reste, nom).toBe("");
      for (const [, variable] of valeur.matchAll(/var\((--color-[\w-]+)\)/g)) {
        expect(theme, `${nom} lit ${variable}`).toContain(variable.slice(2));
      }
    }
  });
});
