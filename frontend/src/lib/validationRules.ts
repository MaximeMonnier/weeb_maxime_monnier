import { z } from "zod";

// Compte comme le serveur : DRF retire les espaces des bords, Python compte des caractères
// et non des unités UTF-16 (un emoji en vaut deux pour `length`).
function longueur(value: string): number {
  return [...value.trim()].length;
}

// Le mot de passe garde ses espaces : le serveur ne les retire pas.
function longueurMotDePasse(value: string): number {
  return [...value].length;
}

// N'écarte que la faute de frappe évidente : l'API tranche le reste.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(value: string): boolean {
  return EMAIL.test(value);
}

// Mêmes classes que PasswordComplexityValidator, gardées par ReglesJumellesTests.
const COMPLEXITE = /(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])/;

function isComplexPassword(value: string): boolean {
  return COMPLEXITE.test(value);
}

// Défaut de MinimumLengthValidator.
const PASSWORD_MIN_LENGTH = 8;

// Borne de MAX_PASSWORD_LENGTH (accounts/validators.py) : au-delà, l'API refuse.
const PASSWORD_MAX_LENGTH = 128;

function isLongEnoughPassword(value: string): boolean {
  return longueurMotDePasse(value) >= PASSWORD_MIN_LENGTH;
}

function isConfirmedPassword(password: string, confirmation: string): boolean {
  return password === confirmation;
}

const TEXTE_LONGUEUR_MIN = 10;
export const CONTENU_LONGUEUR_MAX = 20000;
export const MESSAGE_LONGUEUR_MAX = 5000;
export const COMMENTAIRE_LONGUEUR_MIN = 2;
export const COMMENTAIRE_LONGUEUR_MAX = 2000;

function isShortEnoughPassword(value: string): boolean {
  return longueurMotDePasse(value) <= PASSWORD_MAX_LENGTH;
}

const EMAIL_REQUIS = "L'email est requis";
const EMAIL_INVALIDE = "L'email n'est pas valide";
export const PRENOM_REQUIS = "Le prénom est requis";
export const NOM_REQUIS = "Le nom est requis";
export const MOT_DE_PASSE_REQUIS = "Le mot de passe est requis";
export const MOT_DE_PASSE_ACTUEL_REQUIS = "Le mot de passe actuel est requis";
const MOT_DE_PASSE_TROP_COURT = `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères`;
const MOT_DE_PASSE_TROP_LONG = `Le mot de passe doit contenir au plus ${PASSWORD_MAX_LENGTH} caractères`;
const MOT_DE_PASSE_SIMPLE =
  "Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre";
const CONFIRMATION_REQUISE = "La confirmation du mot de passe est requise";
const CONFIRMATION_DIFFERENTE = "Les mots de passe ne correspondent pas";
export const AIDE_MOT_DE_PASSE = `Au moins ${PASSWORD_MIN_LENGTH} caractères avec majuscule, minuscule et chiffre`;

type Regle = string | undefined;

// useForm tient toute clé présente pour un refus : les règles muettes ne doivent pas en laisser.
export function erreursDe<K extends string>(
  regles: Partial<Record<NoInfer<K>, Regle>>,
): Partial<Record<K, string>> {
  return Object.fromEntries(
    Object.entries(regles).filter(([, message]) => message !== undefined),
  ) as Partial<Record<K, string>>;
}

export function regleRequise(value: string, message: string): Regle {
  return value.trim() ? undefined : message;
}

export function regleEmail(value: string): Regle {
  if (!value.trim()) return EMAIL_REQUIS;
  return isValidEmail(value) ? undefined : EMAIL_INVALIDE;
}

// `sujet` ouvre la phrase : « Le message », « Le contenu ».
const texteRequis = (sujet: string) => `${sujet} est requis`;
const texteTropCourt = (sujet: string, minimum: number) =>
  `${sujet} doit contenir au moins ${minimum} caractères`;
const texteTropLong = (sujet: string, maximum: number) =>
  `${sujet} doit contenir au plus ${maximum} caractères`;

export function regleTexte(
  value: string,
  sujet: string,
  maximum: number,
  minimum: number = TEXTE_LONGUEUR_MIN,
): Regle {
  if (!value.trim()) return texteRequis(sujet);
  if (longueur(value) < minimum) return texteTropCourt(sujet, minimum);
  return longueur(value) > maximum ? texteTropLong(sujet, maximum) : undefined;
}

export function regleNouveauMotDePasse(value: string): Regle {
  if (!value.trim()) return MOT_DE_PASSE_REQUIS;
  if (!isLongEnoughPassword(value)) return MOT_DE_PASSE_TROP_COURT;
  if (!isShortEnoughPassword(value)) return MOT_DE_PASSE_TROP_LONG;
  return isComplexPassword(value) ? undefined : MOT_DE_PASSE_SIMPLE;
}

export function regleConfirmation(password: string, confirmation: string): Regle {
  if (!confirmation.trim()) return CONFIRMATION_REQUISE;
  return isConfirmedPassword(password, confirmation) ? undefined : CONFIRMATION_DIFFERENTE;
}

// Le premier refus seul : un refus de plus sur la même saisie ne dirait rien de neuf.
// Pas de `.min()`/`.max()` de Zod : ils comptent des unités UTF-16, pas des caractères.
function schemaChaine(premierRefus: (value: string) => string | undefined) {
  return z.string().superRefine((value, ctx) => {
    const message = premierRefus(value);
    if (message) ctx.addIssue({ code: "custom", message });
  });
}

export const schemaEmail = schemaChaine((value) => {
  if (!value.trim()) return EMAIL_REQUIS;
  return isValidEmail(value) ? undefined : EMAIL_INVALIDE;
});

export function schemaRequis(message: string) {
  return schemaChaine((value) => (value.trim() ? undefined : message));
}

export function schemaTexte(
  sujet: string,
  maximum: number,
  minimum: number = TEXTE_LONGUEUR_MIN,
) {
  return schemaChaine((value) => {
    if (!value.trim()) return texteRequis(sujet);
    if (longueur(value) < minimum) return texteTropCourt(sujet, minimum);
    return longueur(value) > maximum ? texteTropLong(sujet, maximum) : undefined;
  });
}

export const schemaNouveauMotDePasse = schemaChaine((value) => {
  if (!value.trim()) return MOT_DE_PASSE_REQUIS;
  if (!isLongEnoughPassword(value)) return MOT_DE_PASSE_TROP_COURT;
  if (!isShortEnoughPassword(value)) return MOT_DE_PASSE_TROP_LONG;
  return isComplexPassword(value) ? undefined : MOT_DE_PASSE_SIMPLE;
});

// Nom que les trois formulaires à mot de passe donnent à leur confirmation.
const CLE_CONFIRMATION = "confirmPassword";

// `cle` nomme le champ mot de passe confirmé ; le refus se pose sous `confirmPassword`.
export function avecConfirmation<K extends string>(
  schema: z.ZodObject<Record<K | typeof CLE_CONFIRMATION, z.ZodString>>,
  cle: K,
) {
  return schema.superRefine((valeurs, ctx) => {
    const motDePasse = valeurs[cle];
    const confirmation = valeurs[CLE_CONFIRMATION];
    const message = !confirmation.trim()
      ? CONFIRMATION_REQUISE
      : !isConfirmedPassword(motDePasse, confirmation)
        ? CONFIRMATION_DIFFERENTE
        : undefined;
    if (message) ctx.addIssue({ code: "custom", message, path: [CLE_CONFIRMATION] });
  });
}
