import { describe, expect, it } from "vitest";

import {
  CONFIRMATION_DIFFERENTE,
  CONFIRMATION_REQUISE,
  MOT_DE_PASSE_TROP_LONG,
  erreursDe,
  isComplexPassword,
  isLongEnoughPassword,
  isShortEnoughPassword,
  regleConfirmation,
  regleNouveauMotDePasse,
  regleTexteMinimal,
} from "./validationRules";

describe("regleTexteMinimal", () => {
  it("rogne la saisie avant de compter les caractères", () => {
    expect(regleTexteMinimal("  123456789  ", "Le message")).toBe(
      "Le message doit contenir au moins 10 caractères",
    );
    expect(regleTexteMinimal("1234567890", "Le message")).toBeUndefined();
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

  it("accepte un mot de passe valide", () => {
    expect(regleNouveauMotDePasse("MotDePasseValide123")).toBeUndefined();
  });
});

describe("regleConfirmation", () => {
  it("exige la confirmation", () => {
    expect(regleConfirmation("Abcdefg1", "")).toBe(CONFIRMATION_REQUISE);
  });

  it("refuse une confirmation différente", () => {
    expect(regleConfirmation("Abcdefg1", "Abcdefg2")).toBe(
      CONFIRMATION_DIFFERENTE,
    );
  });

  it("accepte une confirmation identique", () => {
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
