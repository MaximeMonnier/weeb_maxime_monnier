import { describe, expect, it } from "vitest";

const SOURCES = import.meta.glob<string>(
  ["/src/**/*.{ts,tsx}", "!/src/**/*.test.*", "!/src/test/**"],
  { query: "?raw", eager: true, import: "default" },
);

/** La clé écrite : le texte entre guillemets, ou la valeur de la constante du même fichier. */
function cleDe(source: string, nom: string): string {
  const constante = new RegExp(`\\bconst\\s+${nom}\\s*=\\s*([^;]+);`);
  const valeur = nom.startsWith('"') ? nom : constante.exec(source)?.[1];
  return (valeur ?? nom).trim().replaceAll('"', "");
}

describe("page de confidentialité", () => {
  it("compte les clés du stockage", () => {
    const ecritures = Object.fromEntries(
      Object.entries(SOURCES).flatMap(([fichier, source]) => {
        const cles = [
          ...source.matchAll(/localStorage\.setItem\(\s*([^,]+),/g),
        ].map(([, nom]) => cleDe(source, nom));
        return cles.length ? [[fichier, new Set(cles)]] : [];
      }),
    );

    expect(ecritures).toEqual({
      "/src/lib/tokens.ts": new Set(["access", "refresh", "horloge_decalage"]),
      "/src/hooks/useTheme.ts": new Set(["theme"]),
    });
    const page = SOURCES["/src/pages/Privacy.tsx"];
    expect(page).toMatch(/\btrois\s+choses\b/);
    expect(page).toMatch(/écart\s+d'horloge/);
  });
});
