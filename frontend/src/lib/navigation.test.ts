import { describe, expect, it } from "vitest";
import { matchPath } from "react-router-dom";
import { ROUTES } from "../routes";
import type { NavItem } from "../types/navigation";
import * as navigation from "./navigation";

const routesDeclarees = ROUTES.map(({ path }) => path).filter(
  (chemin) => chemin !== "*",
);

const cheminsNommes = Object.entries(navigation.CHEMINS).map(
  ([nom, chemin]): [string, string] => [
    `CHEMINS.${nom}`,
    typeof chemin === "string" ? chemin : chemin(1),
  ],
);

const liensNommes = Object.entries(navigation)
  .filter((entree): entree is [string, NavItem] => entree[0].startsWith("LIEN_"))
  .map(([nom, lien]): [string, string] => [nom, lien.to]);

describe("destinations nommées", () => {
  it("les lister ne passe pas à vide", () => {
    expect(cheminsNommes.length).toBeGreaterThan(0);
    expect(liensNommes.length).toBeGreaterThan(0);
  });

  it.each([...cheminsNommes, ...liensNommes])(
    "mène à une route de l'application : %s",
    (_nom, chemin) => {
      expect(
        routesDeclarees.some((route) => matchPath(route, chemin)),
        chemin,
      ).toBe(true);
    },
  );
});

describe("chemin d'origine", () => {
  // `//` n'a pas d'hôte : `new URL` lève au lieu de rendre une autre origine.
  it("ignore une origine illisible", () => {
    expect(navigation.cheminDOrigine(navigation.etatDOrigine("//"))).toBeNull();
  });
});

describe("adresse d'un article", () => {
  // Le plan du site de l'API (backend/articles/sitemaps.py) publie cette forme.
  it("reste /articles/<id>", () => {
    expect(navigation.CHEMINS.article(42)).toBe("/articles/42");
  });
});
