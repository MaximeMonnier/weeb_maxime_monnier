import { describe, expect, it } from "vitest";

// Lu grâce au `css: true` de `vite.config.ts` : sans lui, une chaîne vide.
import sourceDuCss from "./index.css?raw";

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

  // Sans ce cas, une glob muette rendrait les précédents verts.
  it("fige l'animation de la bande quand elle est en pause", () => {
    expect(blocDe(".en-pause .marquee-group")).toContain(
      "animation-play-state: paused",
    );
  });

  it("lit bien les sources qu'il prétend contrôler", () => {
    expect(CLASSES_MAISON).toContain("nav-link");
    expect(FICHIERS.length).toBeGreaterThan(40);
    expect(VARIANTES.map(({ jeton }) => jeton)).toContain("hover:underline");
    expect(JETONS_DU_HTML).toContain("dark");
  });
});

function blocDe(selecteur: string): string {
  const debut = sourceDuCss.indexOf(`${selecteur} {`);
  if (debut === -1) throw new Error(`bloc ${selecteur} introuvable`);
  return sourceDuCss.slice(debut, sourceDuCss.indexOf("}", debut));
}

const PALETTES = { clair: blocDe("@theme"), sombre: blocDe(".dark") };

function oklchDe(
  theme: keyof typeof PALETTES,
  variable: string,
): [number, number, number] {
  // Prettier coupe parfois la valeur sur trois lignes.
  const trouve = PALETTES[theme].match(
    new RegExp(
      `--${variable}:\\s*oklch\\(\\s*([\\d.]+) ([\\d.]+) ([\\d.]+)\\s*\\)`,
    ),
  );
  if (!trouve) {
    throw new Error(`--${variable} introuvable en ${theme} ou hors oklch()`);
  }
  return [Number(trouve[1]), Number(trouve[2]), Number(trouve[3])];
}

// ΔE OKLab.
function ecartOklab(
  [l1, c1, h1]: [number, number, number],
  [l2, c2, h2]: [number, number, number],
): number {
  const rad = Math.PI / 180;
  return Math.hypot(
    l1 - l2,
    c1 * Math.cos(h1 * rad) - c2 * Math.cos(h2 * rad),
    c1 * Math.sin(h1 * rad) - c2 * Math.sin(h2 * rad),
  );
}

// OKLCH → sRGB linéaire (coefficients d'Ottosson), borné au gamut, puis luminance WCAG.
function luminanceDe([l, c, h]: [number, number, number]): number {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);
  const lms = [
    l + 0.3963377774 * a + 0.2158037573 * b,
    l - 0.1055613458 * a - 0.0638541728 * b,
    l - 0.0894841775 * a - 1.291485548 * b,
  ].map((x) => x ** 3);
  const [rouge, vert, bleu] = [
    [4.0767416621, -3.3077115913, 0.2309699292],
    [-1.2684380046, 2.6097574011, -0.3413193965],
    [-0.0041960863, -0.7034186147, 1.707614701],
  ].map((ligne) =>
    Math.min(
      1,
      Math.max(
        0,
        ligne.reduce((s, k, i) => s + k * lms[i], 0),
      ),
    ),
  );
  return 0.2126 * rouge + 0.7152 * vert + 0.0722 * bleu;
}

function contraste(
  theme: keyof typeof PALETTES,
  texte: string,
  fond: string,
): number {
  const [claire, sombre] = [
    luminanceDe(oklchDe(theme, `color-${texte}`)),
    luminanceDe(oklchDe(theme, `color-${fond}`)),
  ].sort((x, y) => y - x);
  return (claire + 0.05) / (sombre + 0.05);
}

const PAIRES_DE_TEXTE = [
  ...["ink-muted", "ink-caption", "ink-faint", "accent"].flatMap((texte) =>
    ["surface", "surface-alt"].map((fond) => [texte, fond]),
  ),
  ["on-accent", "accent"],
  ["on-accent", "accent-hover"],
];

function couleursDe(bloc: string): string[] {
  return [...bloc.matchAll(/--(color-[\w-]+):/g)].map(([, nom]) => nom);
}

describe("palette de index.css", () => {
  it.each(["clair", "sombre"] as const)(
    "garde un contraste de 4,5:1 pour chaque texte courant (%s)",
    (theme) => {
      const faibles = PAIRES_DE_TEXTE.map(([texte, fond]) => ({
        paire: `${texte} sur ${fond}`,
        ratio: contraste(theme, texte, fond),
      })).filter(({ ratio }) => ratio < 4.5);

      expect(faibles).toEqual([]);
    },
  );

  it("redéfinie sous .dark : chaque couleur du @theme", () => {
    const sombres = new Set(couleursDe(PALETTES.sombre));
    const absentes = couleursDe(PALETTES.clair).filter(
      (nom) => !sombres.has(nom),
    );

    expect(absentes).toEqual([]);
  });

  it("prose-theme : chaque couleur de la typographie lit une variable du @theme", () => {
    const attendues = [
      "body", "headings", "lead", "links", "bold", "counters", "bullets", "hr",
      "quotes", "quote-borders", "captions", "kbd", "kbd-shadows", "code",
      "pre-code", "pre-bg", "th-borders", "td-borders",
    ].map((nom) => `--tw-prose-${nom}`);
    const bloc = blocDe("@utility prose-theme");
    const declarations = [...bloc.matchAll(/(--tw-prose-[\w-]+):\s*([^;]+);/g)];
    const theme = new Set(couleursDe(PALETTES.clair));

    expect(declarations.map(([, nom]) => nom).sort()).toEqual(
      [...attendues].sort(),
    );
    for (const [, nom, valeur] of declarations) {
      // Une couleur écrite en dur ne suivrait pas le mode sombre.
      expect(valeur, nom).toMatch(/var\(--color-[\w-]+\)/);
      const reste = valeur
        .replace(/var\(--color-[\w-]+\)/g, "")
        .replace(/color-mix\(in oklab,\s*\d+%,\s*transparent\)/g, "")
        .trim();
      expect(reste, nom).toBe("");
      for (const [, variable] of valeur.matchAll(/var\((--color-[\w-]+)\)/g)) {
        expect(theme, `${nom} lit ${variable}`).toContain(variable.slice(2));
      }
    }
  });

  // Sous 0,02, l'œil ne voit pas le survol de `surface-alt` à `surface-hover`.
  it.each(["clair", "sombre"] as const)(
    "sépare à l'œil le fond de survol du fond secondaire (%s)",
    (theme) => {
      const repos = oklchDe(theme, "color-surface-alt");
      const survol = oklchDe(theme, "color-surface-hover");

      expect(ecartOklab(repos, survol)).toBeGreaterThan(0.02);
    },
  );
});
