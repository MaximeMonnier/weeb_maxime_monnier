import { describe, expect, it } from "vitest";

import { TITRE_LONGUEUR_MAX } from "../../../lib/validationRules";
import { schemaArticle } from "./envoiArticle";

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

  it("refuse un titre vide ou fait d'espaces avec le message d'avant la borne", () => {
    expect(refusDuTitre("")).toBe("Le titre est requis");
    expect(refusDuTitre("   ")).toBe("Le titre est requis");
  });
});
