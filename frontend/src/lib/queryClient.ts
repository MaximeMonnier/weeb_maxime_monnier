import { QueryClient, type Query } from "@tanstack/react-query";
import type { Article } from "../types/article";
import { statutDe } from "./apiErrors";

// Un module et non un contexte : `tokens.ts` vide listes et articles hors de React.
// Pas de reprise : un échec s'affiche tout de suite. `always` : sans réseau, l'appel échoue au
// lieu d'attendre en pause, puis de partir seul au retour, suppression comprise.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false, networkMode: "always" },
    mutations: { networkMode: "always" },
  },
});

// Préfixe des clés des listes paginées : `useListePaginee` y ajoute l'adresse et l'entrée d'historique.
export const CLE_LISTES = ["liste"] as const;

export const cleDeListe = (url: string, entree: string | undefined) => [...CLE_LISTES, url, entree];

const CLE_ARTICLE = "article";

// Seule écriture de la clé d'un article : sa page la lit, ses actions l'écrivent ou la retirent.
// `Number` : l'adresse `/articles/007` et l'article d'id 7 partagent la même entrée.
export const cleArticle = (id: string | number) => [CLE_ARTICLE, String(Number(id))] as const;

// Écrire ou supprimer un article les périme. Les listes cachées sont retirées, page en vol comprise :
// périmées seulement, une page arrivée après l'écriture les dirait à jour. Celle qui est affichée ne
// repart pas d'elle-même : sa page décide de la recharger (un brouillon, non).
export function invaliderLesListes(): void {
  queryClient.removeQueries({ queryKey: CLE_LISTES, type: "inactive" });
  void queryClient.invalidateQueries({ queryKey: CLE_LISTES, refetchType: "none" });
}

// Un 404 sur un article : supprimé ailleurs, les listes le montrent encore.
export function oublierSiIntrouvable(erreur: unknown): boolean {
  if (statutDe(erreur) !== 404) return false;
  invaliderLesListes();
  return true;
}

// Ce qu'un membre a lu, brouillons compris.
const estDeSession = ({ queryKey }: Query) =>
  queryKey[0] === CLE_LISTES[0] || queryKey[0] === CLE_ARTICLE;

// Session fermée : l'écran reste, le reste part.
export function fermerLaSession(): void {
  queryClient.removeQueries({
    predicate: (requete) => estDeSession(requete) && requete.getObserversCount() === 0,
  });
}

// Son article affiché : une relecture en panne emporterait la fenêtre « Modifier ».
const estLArticleDeLAuteur = ({ state }: Query) =>
  state.status === "success" && !!(state.data as Partial<Article> | undefined)?.is_author;

// Le même membre revient : l'écran se relit sans se vider.
export function relireLaSession(): void {
  fermerLaSession();
  // Une première lecture partie sans jeton serait rejointe, pas refaite.
  void queryClient.cancelQueries({
    predicate: (requete) => estDeSession(requete) && requete.state.data === undefined,
  });
  void queryClient.invalidateQueries({
    predicate: (requete) => estDeSession(requete) && !estLArticleDeLAuteur(requete),
  });
}

// Un autre membre : rien du précédent ne doit se rendre à lui. Vidés et non retirés : un composant
// monté relit le sien.
export function oublierLaSession(): void {
  void queryClient.resetQueries({ predicate: estDeSession });
}
