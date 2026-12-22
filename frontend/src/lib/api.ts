import { statutDe, type ApiError } from "./apiErrors";
import {
  clearTokens,
  estTitulaire,
  getAccessToken,
  getRefreshToken,
  saveTokens,
  sessionOuverte,
  signalerLaFinDeSession,
  titulaire,
} from "./tokens";
import type { Jetons } from "./tokens";

// Absolue dans frontend/.env pour `npm run dev` ; `/api` pour l'image, passée au build depuis
// le .env racine. Tout VITE_ part en clair dans le bundle.
const API_URL = import.meta.env.VITE_API_URL;

// Pas de repli : un défaut silencieux changerait l'oubli en 404 inexplicable.
if (!API_URL) {
  throw new Error(
    "VITE_API_URL est absente : copier frontend/.env.example en frontend/.env, puis relancer Vite.",
  );
}

// DRF authentifie avant les permissions : un jeton périmé ferait répondre 401 à une vue
// AllowAny. Les routes /auth/ partent donc sans jeton, sauf celles-ci.
const ROUTES_AUTH_PROTEGEES = new Set(["/auth/password-change/", "/auth/account/"]);

function needsToken(path: string): boolean {
  return !path.startsWith("/auth/") || ROUTES_AUTH_PROTEGEES.has(path);
}

function envoyer(path: string, options: RequestInit, token: string | null) {
  return fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      // Un FormData garde le Content-Type du navigateur : sans sa boundary, l'API ne lit rien.
      ...(options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
}

// Partagé par les 401 simultanés : le refresh tourne, un second appel serait refusé.
let renouvellementEnCours: Promise<void> | null = null;

const NOM_VERROU = "renouvellement-des-jetons";

// Un seul onglet renouvelle à la fois : le refresh ancien part en liste noire. Sans l'API
// Web Locks (page servie en clair, jsdom), deux onglets peuvent y perdre la session.
async function sousVerrou<T>(tache: () => Promise<T>): Promise<T> {
  return "locks" in navigator ? navigator.locks.request(NOM_VERROU, tache) : tache();
}

// Sans réponse, le renouvellement garderait le verrou, et avec lui tous les appels qui l'attendent.
const DELAI_RENOUVELLEMENT_MS = 10_000;

// Pas de boucle : needsToken écarte /auth/, un 401 ici ne relance aucun renouvellement.
async function renouvelerJetons(refresh: string): Promise<void> {
  // Pas d'`AbortSignal.timeout` : l'horloge factice des tests ne le mène pas.
  const controleur = new AbortController();
  const minuterie = setTimeout(() => controleur.abort(), DELAI_RENOUVELLEMENT_MS);
  try {
    const jetons = await apiFetch<Jetons>("/auth/login/refresh/", {
      method: "POST",
      body: JSON.stringify({ refresh }),
      signal: controleur.signal,
    });
    // Déconnecté ou renouvelé ailleurs pendant l'envoi : ces jetons rouvriraient la session.
    if (getRefreshToken() === refresh) saveTokens(jetons);
  } catch (err) {
    // Seul un 401 dit que le jeton est mort : une panne (réseau, 5xx) le garde et remonte
    // telle quelle, pour que l'appelant ne l'annonce pas comme une session expirée.
    if (statutDe(err) !== 401) throw err;
    // Un autre onglet a pu le faire tourner entre-temps : ses jetons neufs restent.
    if (getRefreshToken() === refresh) clearTokens();
  } finally {
    clearTimeout(minuterie);
  }
}

function preparerNouvelEssai(tokenRefuse: string): Promise<void> {
  renouvellementEnCours ??= sousVerrou(async () => {
    // Relus sous le verrou : un appel voisin, ou un autre onglet, a pu renouveler ou effacer
    // les jetons pendant l'attente.
    if (getAccessToken() !== tokenRefuse) return;

    const refresh = getRefreshToken();
    if (!refresh) {
      clearTokens();
      return;
    }
    await renouvelerJetons(refresh);
  }).finally(() => {
    renouvellementEnCours = null;
  });
  return renouvellementEnCours;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  // Une session que l'écran tient pour fermée n'envoie pas son jeton : le serveur le refuserait,
  // puis le renouvellement, avant un nouvel essai sans lui.
  const ouverte = sessionOuverte();
  if (needsToken(path) && !ouverte && getRefreshToken() !== null) signalerLaFinDeSession();
  const token = needsToken(path) && ouverte ? getAccessToken() : null;
  const membre = titulaire();
  let res = await envoyer(path, options, token);

  // Un seul nouvel essai, sans jeton si la session est finie ou passée à un autre membre, pour
  // ne pas agir en son nom : seule l'API sait si la route est publique.
  if (res.status === 401 && token) {
    await preparerNouvelEssai(token);
    res = await envoyer(path, options, estTitulaire(membre) ? getAccessToken() : null);
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw { status: res.status, data } as ApiError;
  }

  return (res.status === 204 ? null : await res.json()) as T;
}
