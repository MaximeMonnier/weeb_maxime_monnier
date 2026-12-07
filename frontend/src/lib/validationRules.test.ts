import { describe, expect, it } from "vitest";

import {
  erreursDe,
  regleConfirmation,
  regleNouveauMotDePasse,
  regleTexte,
} from "./validationRules";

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

  it("accepte 128 caractères", () => {
    expect(regleNouveauMotDePasse("Aa1" + "x".repeat(125))).toBeUndefined();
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

  it("accepte une majuscule, une minuscule et un chiffre", () => {
    expect(regleNouveauMotDePasse("MotDePasseValide123")).toBeUndefined();
  });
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
