import { describe, expect, it } from "vitest";
import { adresseAvecFiltres, normaliserRecherche } from "./recherche";

describe("normaliserRecherche", () => {
  it.each([
    ["  formulaires  ", "formulaires"],
    ["formu\0laire", "formulaire"],
    ["\0", ""],
    ["   ", ""],
    ["mode sombre", "mode sombre"],
  ])("%j devient %j", (saisie, attendu) => {
    expect(normaliserRecherche(saisie)).toBe(attendu);
  });

  it("rend le même texte au second passage", () => {
    // La coupe tombe juste après une espace, qui doit partir dès le premier passage.
    const coupe = normaliserRecherche(`${"a".repeat(199)} b`);

    expect(coupe).toBe("a".repeat(199));
    expect(normaliserRecherche(coupe)).toBe(coupe);
  });

  it("coupe en comptant un emoji pour un caractère", () => {
    expect(normaliserRecherche("😀".repeat(201))).toBe("😀".repeat(200));
  });
});

describe("adresseAvecFiltres", () => {
  it("écarte les filtres vides, et rend la base nue s'il n'en reste aucun", () => {
    expect(adresseAvecFiltres("/blog", { category: "", q: "" })).toBe("/blog");
    expect(adresseAvecFiltres("/blog", { category: "design", q: "" })).toBe(
      "/blog?category=design",
    );
  });

  it("encode les valeurs", () => {
    expect(adresseAvecFiltres("/blog", { q: "mode sombre" })).toBe(
      "/blog?q=mode+sombre",
    );
  });
});
