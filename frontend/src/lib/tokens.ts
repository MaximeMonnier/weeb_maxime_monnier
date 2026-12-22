import { fermerLaSession, oublierLaSession, relireLaSession } from "./queryClient";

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

// L'encodage de la charge d'un jeton et de l'`uid` d'un lien. Lève si le texte est illisible.
export function decoderBase64Url(texte: string): string {
  return atob(texte.replace(/-/g, "+").replace(/_/g, "/"));
}

// Lue sans vérifier la signature : c'est l'affaire du serveur.
function chargeDe(jeton: string): Record<string, unknown> | null {
  try {
    return JSON.parse(decoderBase64Url(jeton.split(".")[1]));
  } catch {
    return null;
  }
}

function datesDe(jeton: string): { exp: number; iat: number | null } | null {
  const charge = chargeDe(jeton);
  if (typeof charge?.exp !== "number") return null;
  return { exp: charge.exp, iat: typeof charge.iat === "number" ? charge.iat : null };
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

// Le membre de la session ouverte, tel que simplejwt l'écrit dans le refresh.
export function titulaire(): string | null {
  const refresh = getRefreshToken();
  if (refresh === null || !sessionOuverte()) return null;
  const membre = chargeDe(refresh)?.user_id;
  return typeof membre === "string" ? membre : null;
}

// La session ouverte est-elle toujours celle de ce membre ? Jamais pour personne (null).
export function estTitulaire(membre: string | null): boolean {
  return membre !== null && titulaire() === membre;
}

// En mémoire seulement : le cache qu'ils décrivent ne survit pas non plus à la page.
let titulaireVu = titulaire();
let dernierMembreConnu = titulaireVu;

export function dernierMembre(): string | null {
  return dernierMembreConnu;
}

// Le cache suit le membre, pas le jeton. À appeler après toute écriture, avant de prévenir.
function suivreLeMembre(): void {
  const avant = titulaireVu;
  titulaireVu = titulaire();
  if (titulaireVu === null) {
    fermerLaSession();
  } else if (titulaireVu !== dernierMembreConnu) {
    dernierMembreConnu = titulaireVu;
    oublierLaSession();
  } else if (avant === null) {
    relireLaSession();
  }
}

export function saveTokens(tokens: Jetons): void {
  // `iat` vient d'être posé par le serveur : l'écart avec maintenant est celui des deux horloges.
  // Écrit avant les jetons : un autre onglet relit la session dès leur événement.
  const iat = datesDe(tokens.refresh)?.iat;
  if (iat == null) localStorage.removeItem(CLE_DECALAGE);
  else localStorage.setItem(CLE_DECALAGE, String(Math.round(Date.now() / 1000 - iat)));
  localStorage.setItem(CLE_ACCES, tokens.access);
  localStorage.setItem(CLE_RENOUVELLEMENT, tokens.refresh);
  suivreLeMembre();
  prevenirAbonnes();
}

// Expirée sans écriture : rien n'a prévenu les abonnés, qui relisent alors `sessionOuverte`.
export function signalerLaFinDeSession(): void {
  // Une seule fois : chaque appel retirerait les listes gardées pour le retour arrière.
  if (titulaireVu !== null) suivreLeMembre();
  prevenirAbonnes();
}

export function clearTokens(): void {
  localStorage.removeItem(CLE_ACCES);
  localStorage.removeItem(CLE_RENOUVELLEMENT);
  localStorage.removeItem(CLE_DECALAGE);
  suivreLeMembre();
  prevenirAbonnes();
}

// Clé null : l'autre onglet a vidé tout le localStorage.
function concerneLesJetons(evenement: StorageEvent): boolean {
  return [null, CLE_ACCES, CLE_RENOUVELLEMENT].includes(evenement.key);
}

// Un seul écouteur pour tous les abonnés : chacun relancerait la lecture des listes affichées.
function surAutreOnglet(evenement: StorageEvent) {
  if (!concerneLesJetons(evenement)) return;
  suivreLeMembre();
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
