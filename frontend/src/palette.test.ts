import { describe, expect, it } from "vitest";
import { blocDe } from "./test/css";

const PALETTES = { clair: blocDe("@theme"), sombre: blocDe(".dark") };

function oklchDe(
  theme: keyof typeof PALETTES,
  variable: string,
): [number, number, number] {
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
  ...["ink", "ink-soft", "ink-faint", "accent", "success", "error"].flatMap(
    (texte) => ["surface", "surface-alt"].map((fond) => [texte, fond]),
  ),
  ["accent", "surface-hover"],
  // Le texte indicatif des champs.
  ["ink-faint", "field"],
  ["ink-faint", "field-focus"],
  ["on-accent", "accent"],
  ["on-accent", "accent-hover"],
];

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

  // WCAG 1.4.11 : le bord seul dit où est le champ.
  it.each(["clair", "sombre"] as const)(
    "borde les champs à 3:1 (%s)",
    (theme) => {
      expect(blocDe(".form-input")).toContain("solid var(--color-field-line)");
      for (const fond of ["field", "surface", "surface-alt"]) {
        expect(
          contraste(theme, "field-line", fond),
          fond,
        ).toBeGreaterThanOrEqual(3);
      }
    },
  );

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
