import { oublierLesListes } from "./queryClient";

// Seul fichier à toucher aux jetons, sinon les abonnés ne sont pas prévenus.
// Renommer une clé déconnecterait toutes les sessions ouvertes.
const CLE_ACCES = "access";
const CLE_RENOUVELLEMENT = "refresh";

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

export function saveTokens(tokens: Jetons): void {
  localStorage.setItem(CLE_ACCES, tokens.access);
  localStorage.setItem(CLE_RENOUVELLEMENT, tokens.refresh);
  prevenirAbonnes();
}

export function clearTokens(): void {
  localStorage.removeItem(CLE_ACCES);
  localStorage.removeItem(CLE_RENOUVELLEMENT);
  oublierLesListes();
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
  oublierLesListes();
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
