import { oublierLaSession } from "./queryClient";

// Seul fichier à toucher aux jetons, sinon les abonnés ne sont pas prévenus.
// Renommer une clé déconnecterait toutes les sessions ouvertes.
const CLE_ACCES = "access";
const CLE_RENOUVELLEMENT = "refresh";
// Avance de l'horloge du poste sur celle du serveur, en secondes : `exp` est une heure du serveur.
const CLE_DECALAGE = "horloge_decalage";

export type Jetons = { access: string; refresh: string };

type Abonne = () => void;

const abonnes = new Set<Abonne>();

function prevenirAbonnes() {
  abonnes.forEach((abonne) => abonne());
}

export function getAccessToken(): string | null {
  return localStorage.getItem(CLE_ACCES);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(CLE_RENOUVELLEMENT);
}

// Seuls `exp` et `iat` se lisent ici, sans vérifier la signature : c'est l'affaire du serveur.
function datesDe(jeton: string): { exp: number; iat: number | null } | null {
  try {
    const milieu = jeton.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp, iat } = JSON.parse(atob(milieu));
    if (typeof exp !== "number") return null;
    return { exp, iat: typeof iat === "number" ? iat : null };
  } catch {
    return null;
  }
}

// Un refresh illisible ou périmé vaut déconnecté. Sans effet : rien ne s'efface ici.
export function sessionOuverte(): boolean {
  const refresh = getRefreshToken();
  if (refresh === null) return false;
  const dates = datesDe(refresh);
  if (dates === null) return false;
  const decalage = Number(localStorage.getItem(CLE_DECALAGE)) || 0;
  return (dates.exp + decalage) * 1000 > Date.now();
}

export function saveTokens(tokens: Jetons): void {
  localStorage.setItem(CLE_ACCES, tokens.access);
  localStorage.setItem(CLE_RENOUVELLEMENT, tokens.refresh);
  // `iat` vient d'être posé par le serveur : l'écart avec maintenant est celui des deux horloges.
  const iat = datesDe(tokens.refresh)?.iat;
  if (iat == null) localStorage.removeItem(CLE_DECALAGE);
  else localStorage.setItem(CLE_DECALAGE, String(Math.round(Date.now() / 1000 - iat)));
  prevenirAbonnes();
}

// Expirée sans écriture : rien n'a prévenu les abonnés, qui relisent alors `sessionOuverte`.
export function signalerLaFinDeSession(): void {
  prevenirAbonnes();
}

export function clearTokens(): void {
  localStorage.removeItem(CLE_ACCES);
  localStorage.removeItem(CLE_RENOUVELLEMENT);
  localStorage.removeItem(CLE_DECALAGE);
  oublierLaSession();
  prevenirAbonnes();
}

// Clé null : l'autre onglet a vidé tout le localStorage.
function concerneLesJetons(evenement: StorageEvent): boolean {
  return [null, CLE_ACCES, CLE_RENOUVELLEMENT].includes(evenement.key);
}

// Un seul écouteur pour tous les abonnés : chacun relancerait la lecture des listes affichées.
function surAutreOnglet(evenement: StorageEvent) {
  if (!concerneLesJetons(evenement)) return;
  // Un autre membre a pu s'y connecter.
  oublierLaSession();
  prevenirAbonnes();
}

export function subscribeToTokens(abonne: Abonne): () => void {
  if (abonnes.size === 0) window.addEventListener("storage", surAutreOnglet);
  abonnes.add(abonne);

  return () => {
    abonnes.delete(abonne);
    if (abonnes.size === 0) window.removeEventListener("storage", surAutreOnglet);
  };
}
