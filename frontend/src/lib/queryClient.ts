import { QueryClient, type Query } from "@tanstack/react-query";
import type { Article } from "../types/article";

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

// Ce qu'un membre a lu, brouillons compris.
const estDeSession = ({ queryKey }: Query) =>
  queryKey[0] === CLE_LISTES[0] || queryKey[0] === CLE_ARTICLE;

// Session fermée : l'écran reste, le reste part. Compté en lecteurs : les ajouts d'une liste, sans
// `queryFn`, passent pour inactifs même affichés.
export function fermerLaSession(): void {
  queryClient.removeQueries({
    predicate: (requete) => estDeSession(requete) && requete.getObserversCount() === 0,
  });
}

// Le même membre revient : l'écran se relit sans se vider. Pas son propre article, dont la fenêtre
// « Modifier » repartirait à zéro s'il avait changé.
export function relireLaSession(): void {
  fermerLaSession();
  void queryClient.invalidateQueries({
    predicate: (requete) =>
      estDeSession(requete) && !(requete.state.data as Partial<Article> | undefined)?.is_author,
  });
}

// Un autre membre : rien du précédent ne doit se rendre à lui. Vidés et non retirés : un composant
// monté relit le sien.
export function oublierLaSession(): void {
  void queryClient.resetQueries({ predicate: estDeSession });
}
