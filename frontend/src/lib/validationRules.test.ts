import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  avecConfirmation,
  erreursDe,
  regleConfirmation,
  regleNouveauMotDePasse,
  regleTexte,
  schemaEmail,
  schemaNouveauMotDePasse,
  schemaRequis,
  schemaTexte,
} from "./validationRules";

// Le premier message du refus, ou undefined si la saisie passe.
function refus(schema: z.ZodType, saisie: unknown): string | undefined {
  const resultat = schema.safeParse(saisie);
  return resultat.success ? undefined : resultat.error.issues[0]?.message;
}

describe("regleTexte", () => {
  it("rogne la saisie avant de compter les caractères", () => {
    expect(regleTexte("  123456789  ", "Le message", 20)).toBe(
      "Le message doit contenir au moins 10 caractères",
    );
    expect(regleTexte("1234567890", "Le message", 20)).toBeUndefined();
  });

  it("accepte le maximum et refuse le caractère suivant", () => {
    expect(regleTexte("x".repeat(20), "Le message", 20)).toBeUndefined();
    expect(regleTexte("x".repeat(21), "Le message", 20)).toBe(
      "Le message doit contenir au plus 20 caractères",
    );
  });

  it("applique le minimum donné à la place de celui par défaut", () => {
    expect(regleTexte("x", "Le commentaire", 20, 2)).toBe(
      "Le commentaire doit contenir au moins 2 caractères",
    );
    expect(regleTexte("xx", "Le commentaire", 20, 2)).toBeUndefined();
  });
});

describe("regleNouveauMotDePasse", () => {
  it("refuse 7 caractères et accepte 8", () => {
    expect(regleNouveauMotDePasse("Aa1xxxx")).toBe(
      "Le mot de passe doit contenir au moins 8 caractères",
    );
    expect(regleNouveauMotDePasse("Aa1xxxxx")).toBeUndefined();
  });

  it("compte les espaces des bords, que le serveur garde", () => {
    expect(regleNouveauMotDePasse(" Abcdef1")).toBeUndefined();
    expect(regleNouveauMotDePasse("Aa1" + "x".repeat(125) + " ")).toBe(
      "Le mot de passe doit contenir au plus 128 caractères",
    );
  });

  it("compte un emoji pour un caractère, comme le serveur", () => {
    expect(regleNouveauMotDePasse("Aa1" + "😀".repeat(125))).toBeUndefined();
  });

  it.each(["motdepassesansrien", "motdepasse123", "MOTDEPASSE123"])(
    "refuse %s, sans majuscule, minuscule ou chiffre",
    (motDePasse) => {
      expect(regleNouveauMotDePasse(motDePasse)).toBe(
        "Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre",
      );
    },
  );
});

describe("regleConfirmation", () => {
  it("exige la confirmation", () => {
    expect(regleConfirmation("Abcdefg1", "")).toBe(
      "La confirmation du mot de passe est requise",
    );
  });

  it("refuse une confirmation différente et accepte la même", () => {
    expect(regleConfirmation("Abcdefg1", "Abcdefg2")).toBe(
      "Les mots de passe ne correspondent pas",
    );
    expect(regleConfirmation("Abcdefg1", "Abcdefg1")).toBeUndefined();
  });
});

describe("erreursDe", () => {
  it("retire les règles muettes : useForm tient toute clé présente pour un refus", () => {
    expect(
      erreursDe({ email: undefined, message: "Le message est requis" }),
    ).toEqual({ message: "Le message est requis" });
  });
});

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
      "Le mot de passe doit contenir au plus 128 caractères",
    ],
    [
      "motdepasse123",
      "Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre",
    ],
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
      "Le mot de passe doit contenir au plus 128 caractères",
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
