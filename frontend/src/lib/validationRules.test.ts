import { describe, expect, it } from "vitest";

import {
  CONFIRMATION_REQUISE,
  MOT_DE_PASSE_TROP_LONG,
  erreursDe,
  isComplexPassword,
  isLongEnoughPassword,
  isShortEnoughPassword,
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

describe("longueur du mot de passe", () => {
  it("accepte 128 caractères et refuse le 129e", () => {
    const limite = "Aa1" + "x".repeat(125);
    expect(isShortEnoughPassword(limite)).toBe(true);
    expect(isShortEnoughPassword(limite + "x")).toBe(false);
  });

  it("refuse 7 caractères et accepte 8", () => {
    expect(isLongEnoughPassword("Aa1xxxx")).toBe(false);
    expect(isLongEnoughPassword("Aa1xxxxx")).toBe(true);
  });
});

describe("complexité du mot de passe", () => {
  it.each(["motdepassesansrien", "motdepasse123", "MOTDEPASSE123"])(
    "refuse %s",
    (motDePasse) => {
      expect(isComplexPassword(motDePasse)).toBe(false);
    },
  );

  it("accepte une majuscule, une minuscule et un chiffre", () => {
    expect(isComplexPassword("MotDePasseValide123")).toBe(true);
  });
});

describe("regleNouveauMotDePasse", () => {
  it("refuse 129 caractères avec le message de la borne haute", () => {
    expect(regleNouveauMotDePasse("Aa1" + "x".repeat(126))).toBe(
      MOT_DE_PASSE_TROP_LONG,
    );
  });

  it("compte les espaces des bords, que le serveur garde", () => {
    expect(regleNouveauMotDePasse(" Abcdef1")).toBeUndefined();
    expect(regleNouveauMotDePasse("Aa1" + "x".repeat(125) + " ")).toBe(
      MOT_DE_PASSE_TROP_LONG,
    );
  });

  it("compte un emoji pour un caractère, comme le serveur", () => {
    expect(regleNouveauMotDePasse("Aa1" + "😀".repeat(125))).toBeUndefined();
  });
});

describe("regleConfirmation", () => {
  it("exige la confirmation", () => {
    expect(regleConfirmation("Abcdefg1", "")).toBe(CONFIRMATION_REQUISE);
  });

});

describe("erreursDe", () => {
  it("retire les règles muettes : useForm tient toute clé présente pour un refus", () => {
    expect(
      erreursDe({ email: undefined, message: "Le message est requis" }),
    ).toEqual({ message: "Le message est requis" });
  });
});
