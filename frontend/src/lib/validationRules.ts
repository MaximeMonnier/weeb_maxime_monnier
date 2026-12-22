import { z } from "zod";

// Défaut de MinimumLengthValidator.
const PASSWORD_MIN_LENGTH = 8;

// Borne de MAX_PASSWORD_LENGTH (accounts/validators.py) : au-delà, l'API refuse.
const PASSWORD_MAX_LENGTH = 128;

const TEXTE_LONGUEUR_MIN = 10;
export const TITRE_LONGUEUR_MAX = 200;
export const NOM_LONGUEUR_MAX = 150;
export const CONTENU_LONGUEUR_MAX = 20000;
export const MESSAGE_LONGUEUR_MAX = 5000;
export const COMMENTAIRE_LONGUEUR_MIN = 2;
export const COMMENTAIRE_LONGUEUR_MAX = 2000;

// N'écarte que la faute de frappe évidente : l'API tranche le reste.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Mêmes classes que PasswordComplexityValidator, gardées par ReglesJumellesTests.
const COMPLEXITE = /(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])/;

const EMAIL_REQUIS = "L'email est requis";
const EMAIL_INVALIDE = "L'email n'est pas valide";
export const MOT_DE_PASSE_REQUIS = "Le mot de passe est requis";
export const MOT_DE_PASSE_ACTUEL_REQUIS = "Le mot de passe actuel est requis";
const MOT_DE_PASSE_TROP_COURT = `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères`;
// Les deux suivants valent mot pour mot les MESSAGE du serveur (point final compris), en chaîne
// simple pour que ReglesJumellesTests les lise ; 128 y est gardé par un autre de ses tests.
const MOT_DE_PASSE_TROP_LONG = "Le mot de passe doit contenir au plus 128 caractères.";
const MOT_DE_PASSE_SIMPLE =
  "Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre.";
const CONFIRMATION_REQUISE = "La confirmation du mot de passe est requise";
const CONFIRMATION_DIFFERENTE = "Les mots de passe ne correspondent pas";
export const AIDE_MOT_DE_PASSE = `Au moins ${PASSWORD_MIN_LENGTH} caractères avec majuscule, minuscule et chiffre`;
export const AIDE_EMAIL = "Nous ne partagerons jamais votre email";

// Compte comme le serveur : DRF retire les espaces des bords, Python compte des caractères
// et non des unités UTF-16 (un emoji en vaut deux pour `length`).
function longueur(value: string): number {
  return [...value.trim()].length;
}

// Le mot de passe garde ses espaces : le serveur ne les retire pas.
function longueurMotDePasse(value: string): number {
  return [...value].length;
}

// Un seul refus par saisie, le premier.
// Pas de `.min()`/`.max()` de Zod : ils comptent des unités UTF-16, pas des caractères.
function schemaChaine(regle: (value: string) => string | undefined) {
  return z.string().superRefine((value, ctx) => {
    const message = regle(value);
    if (message) ctx.addIssue({ code: "custom", message });
  });
}

export const schemaEmail = schemaChaine((value) => {
  if (!value.trim()) return EMAIL_REQUIS;
  return EMAIL.test(value) ? undefined : EMAIL_INVALIDE;
});

export function schemaRequis(message: string) {
  return schemaChaine((value) => (value.trim() ? undefined : message));
}

// `sujet` ouvre la phrase : « Le message », « Le contenu ».
export function schemaTexte(
  sujet: string,
  maximum: number,
  minimum: number = TEXTE_LONGUEUR_MIN,
) {
  return schemaChaine((value) => {
    if (!value.trim()) return `${sujet} est requis`;
    if (longueur(value) < minimum) {
      return `${sujet} doit contenir au moins ${minimum} caractères`;
    }
    return longueur(value) > maximum
      ? `${sujet} doit contenir au plus ${maximum} caractères`
      : undefined;
  });
}

// Le vide est déjà refusé comme requis : le minimum de 1 ne produit jamais son propre message.
export function schemaNom(sujet: string) {
  return schemaTexte(sujet, NOM_LONGUEUR_MAX, 1);
}

export const schemaNouveauMotDePasse = schemaChaine((value) => {
  if (!value.trim()) return MOT_DE_PASSE_REQUIS;
  const taille = longueurMotDePasse(value);
  if (taille < PASSWORD_MIN_LENGTH) return MOT_DE_PASSE_TROP_COURT;
  if (taille > PASSWORD_MAX_LENGTH) return MOT_DE_PASSE_TROP_LONG;
  return COMPLEXITE.test(value) ? undefined : MOT_DE_PASSE_SIMPLE;
});

// Nom que les trois formulaires à mot de passe donnent à leur confirmation.
const CLE_CONFIRMATION = "confirmPassword";

// `cle` nomme le champ mot de passe confirmé.
export function avecConfirmation<
  K extends string,
  S extends Record<K | typeof CLE_CONFIRMATION, z.ZodString>,
>(schema: z.ZodObject<S>, cle: K) {
  return schema.superRefine((valeurs, ctx) => {
    // TypeScript ne résout pas la sortie d'un `ZodObject` à clé générique : la contrainte du
    // paramètre garantit déjà deux `ZodString`.
    const champs = valeurs as Record<string, string>;
    const confirmation = champs[CLE_CONFIRMATION];
    const refuser = (message: string) =>
      ctx.addIssue({ code: "custom", message, path: [CLE_CONFIRMATION] });
    if (!confirmation.trim()) refuser(CONFIRMATION_REQUISE);
    else if (champs[cle] !== confirmation) refuser(CONFIRMATION_DIFFERENTE);
  });
}
