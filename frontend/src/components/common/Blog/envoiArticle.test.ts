import { describe, expect, it } from "vitest";

import { TITRE_LONGUEUR_MAX } from "../../../lib/validationRules";
import { CODE } from "../../../test/articles";
import {
  champsModifies,
  schemaArticle,
  slugsAEnvoyer,
} from "./envoiArticle";

const VALIDE = {
  title: "Un titre",
  content: "x".repeat(10),
  cover: null,
  status: "published" as const,
  category_slugs: [],
};

// Le premier message du refus du titre, ou undefined si le titre passe.
function refusDuTitre(title: string): string | undefined {
  const resultat = schemaArticle.safeParse({ ...VALIDE, title });
  return resultat.success
    ? undefined
    : resultat.error.issues.find(({ path }) => path[0] === "title")?.message;
}

describe("schéma d'article", () => {
  it("refuse un titre de 201 caractères et accepte celui de 200", () => {
    expect(refusDuTitre("x".repeat(TITRE_LONGUEUR_MAX))).toBeUndefined();
    expect(refusDuTitre("x".repeat(TITRE_LONGUEUR_MAX + 1))).toBe(
      "Le titre doit contenir au plus 200 caractères",
    );
  });
});

describe("envoi d'une modification", () => {
  // Cocher une case l'écarte déjà : seul ce cas tient le filtre.
  it("écarte une catégorie que la liste n'a plus", () => {
    expect(
      slugsAEnvoyer(["code", "design"], [CODE]),
    ).toEqual(["code"]);
  });

  it("ne garde que les champs modifiés", () => {
    const initiales = { ...VALIDE, category_slugs: ["code", "design"] };

    // Les mêmes catégories dans un autre ordre ne sont pas une modification.
    expect(
      champsModifies({ ...initiales, category_slugs: ["design", "code"] }, initiales),
    ).toEqual({});
    expect(
      champsModifies(
        { ...initiales, title: "Titre corrigé", cover: "retiree", category_slugs: [] },
        initiales,
      ),
    ).toEqual({ title: "Titre corrigé", cover: "retiree", category_slugs: [] });
  });
});
