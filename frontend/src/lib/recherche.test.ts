import { describe, expect, it } from "vitest";
import { normaliserRecherche } from "./recherche";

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
