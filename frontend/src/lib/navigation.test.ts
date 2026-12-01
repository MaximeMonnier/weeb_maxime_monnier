import { describe, expect, it } from "vitest";
import { ROUTES } from "../routes";
import { CHEMINS } from "./navigation";

const cheminsDeLApp = ROUTES.map(({ path }) => path);

describe("CHEMINS", () => {
  it.each(Object.entries(CHEMINS).filter(([, chemin]) => typeof chemin === "string"))(
    "chaque chemin existe dans ROUTES : %s",
    (_nom, chemin) => {
      expect(cheminsDeLApp).toContain(chemin);
    },
  );

  it("le chemin d'un article suit la route /articles/:id", () => {
    expect(cheminsDeLApp).toContain("/articles/:id");
    expect(CHEMINS.article(7)).toBe("/articles/7");
  });
});
