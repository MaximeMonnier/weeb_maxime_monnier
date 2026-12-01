import { describe, expect, it } from "vitest";
import { routesDeLApp } from "../test/routes";
import { CHEMINS, cheminDOrigine, etatDOrigine } from "./navigation";

describe("CHEMINS", () => {
  it.each(Object.entries(CHEMINS).filter(([, chemin]) => typeof chemin === "string"))(
    "chaque chemin existe dans ROUTES : %s",
    (_nom, chemin) => {
      expect(routesDeLApp()).toContain(chemin);
    },
  );
});

describe("origine passée à la connexion", () => {
  it("l'état fabriqué par un côté est relu par l'autre : origine", () => {
    expect(cheminDOrigine(etatDOrigine("/blog"))).toBe("/blog");
  });
});
