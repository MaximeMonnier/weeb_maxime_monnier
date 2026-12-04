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
