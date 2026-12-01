import { describe, expect, it } from "vitest";
import { ROUTES } from "../routes";
import { routesDeLApp } from "../test/routes";
import { CHEMINS } from "./navigation";

describe("CHEMINS", () => {
  it.each(Object.entries(CHEMINS).filter(([, chemin]) => typeof chemin === "string"))(
    "chaque chemin existe dans ROUTES : %s",
    (_nom, chemin) => {
      expect(routesDeLApp()).toContain(chemin);
    },
  );

  it("le chemin d'un article suit la route /articles/:id", () => {
    expect(ROUTES.some(({ path }) => path === "/articles/:id")).toBe(true);
    expect(CHEMINS.article(7)).toBe("/articles/7");
  });
});
