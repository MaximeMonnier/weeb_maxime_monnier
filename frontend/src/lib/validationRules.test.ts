import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  NOM_LONGUEUR_MAX,
  avecConfirmation,
  schemaEmail,
  schemaNom,
  schemaNouveauMotDePasse,
  schemaRequis,
  schemaTexte,
} from "./validationRules";

// Le premier message du refus, ou undefined si la saisie passe.
function refus(schema: z.ZodType, saisie: unknown): string | undefined {
  const resultat = schema.safeParse(saisie);
  return resultat.success ? undefined : resultat.error.issues[0]?.message;
}

describe("schéma email", () => {
  it.each([
    ["", "L'email est requis"],
    ["   ", "L'email est requis"],
    ["sans-arobase", "L'email n'est pas valide"],
    ["a@b", "L'email n'est pas valide"],
    ["a b@c.fr", "L'email n'est pas valide"],
  ])("refuse %j", (saisie, message) => {
    expect(refus(schemaEmail, saisie)).toBe(message);
  });

  it("accepte une adresse bien formée", () => {
    expect(refus(schemaEmail, "ada@exemple.fr")).toBeUndefined();
  });
});

describe("schéma requis", () => {
  it("refuse le vide et les espaces seuls avec le message donné", () => {
    const schema = schemaRequis("Le prénom est requis");
    expect(refus(schema, "")).toBe("Le prénom est requis");
    expect(refus(schema, "   ")).toBe("Le prénom est requis");
    expect(refus(schema, " Ada ")).toBeUndefined();
  });
});

describe("schéma nom", () => {
  it("refuse un nom de 151 caractères et accepte celui de 150", () => {
    const schema = schemaNom("Le nom");
    expect(refus(schema, "x".repeat(NOM_LONGUEUR_MAX))).toBeUndefined();
    expect(refus(schema, "x".repeat(NOM_LONGUEUR_MAX + 1))).toBe(
      "Le nom doit contenir au plus 150 caractères",
    );
  });

  it("refuse le vide avec le message d'un champ requis", () => {
    expect(refus(schemaNom("Le prénom"), "  ")).toBe("Le prénom est requis");
  });
});

describe("schéma texte", () => {
  const schema = schemaTexte("Le message", 20);

  it("exige le texte, puis le minimum par défaut, après avoir rogné les bords", () => {
    expect(refus(schema, "   ")).toBe("Le message est requis");
    expect(refus(schema, "  123456789  ")).toBe(
      "Le message doit contenir au moins 10 caractères",
    );
    expect(refus(schema, "1234567890")).toBeUndefined();
  });

  it("accepte le maximum et refuse le caractère suivant", () => {
    expect(refus(schema, "x".repeat(20))).toBeUndefined();
    expect(refus(schema, "x".repeat(21))).toBe(
      "Le message doit contenir au plus 20 caractères",
    );
  });

  it("applique le minimum donné à la place de celui par défaut", () => {
    const commentaire = schemaTexte("Le commentaire", 20, 2);
    expect(refus(commentaire, "x")).toBe("Le commentaire doit contenir au moins 2 caractères");
    expect(refus(commentaire, "xx")).toBeUndefined();
  });

  it("compte un emoji pour un caractère, comme le serveur", () => {
    expect(refus(schema, "😀".repeat(20))).toBeUndefined();
    expect(refus(schema, "😀".repeat(21))).toBe(
      "Le message doit contenir au plus 20 caractères",
    );
  });
});

describe("schéma nouveau mot de passe", () => {
  it.each([
    ["", "Le mot de passe est requis"],
    ["Aa1xxxx", "Le mot de passe doit contenir au moins 8 caractères"],
    [
      "Aa1" + "x".repeat(126),
      "Le mot de passe doit contenir au plus 128 caractères.",
    ],
    ...["motdepassesansrien", "motdepasse123", "MOTDEPASSE123"].map((saisie) => [
      saisie,
      "Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre.",
    ]),
  ])("refuse %j", (saisie, message) => {
    expect(refus(schemaNouveauMotDePasse, saisie)).toBe(message);
  });

  it("accepte 8 caractères, ses espaces des bords, et un emoji vaut un caractère", () => {
    expect(refus(schemaNouveauMotDePasse, "Aa1xxxxx")).toBeUndefined();
    expect(refus(schemaNouveauMotDePasse, " Abcdef1")).toBeUndefined();
    expect(refus(schemaNouveauMotDePasse, "Aa1" + "😀".repeat(125))).toBeUndefined();
  });

  it("compte les espaces des bords vers le maximum, que le serveur garde", () => {
    expect(refus(schemaNouveauMotDePasse, "Aa1" + "x".repeat(125) + " ")).toBe(
      "Le mot de passe doit contenir au plus 128 caractères.",
    );
  });
});

describe("schéma avec confirmation", () => {
  const schema = avecConfirmation(
    z.object({ new_password: schemaNouveauMotDePasse, confirmPassword: z.string() }),
    "new_password",
  );
  const messages = (saisie: object) => {
    const resultat = schema.safeParse(saisie);
    return resultat.success
      ? []
      : resultat.error.issues.map((e) => [e.path.join("."), e.message]);
  };

  it("exige la confirmation sous confirmPassword", () => {
    expect(messages({ new_password: "Abcdefg1", confirmPassword: "  " })).toEqual([
      ["confirmPassword", "La confirmation du mot de passe est requise"],
    ]);
  });

  it("refuse une confirmation différente et accepte la même", () => {
    expect(messages({ new_password: "Abcdefg1", confirmPassword: "Abcdefg2" })).toEqual([
      ["confirmPassword", "Les mots de passe ne correspondent pas"],
    ]);
    expect(messages({ new_password: "Abcdefg1", confirmPassword: "Abcdefg1" })).toEqual([]);
  });

  it("rend aussi le refus du mot de passe, sans le taire derrière la confirmation", () => {
    expect(messages({ new_password: "court", confirmPassword: "autre" })).toEqual([
      ["new_password", "Le mot de passe doit contenir au moins 8 caractères"],
      ["confirmPassword", "Les mots de passe ne correspondent pas"],
    ]);
  });
});
