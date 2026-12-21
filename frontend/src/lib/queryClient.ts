import { QueryClient } from "@tanstack/react-query";

// Un module et non un contexte : `tokens.ts` vide listes et articles hors de React.
// Pas de reprise : un échec s'affiche tout de suite.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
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

// Une session qui change : les listes et les articles lus par le membre d'avant, brouillons compris,
// ne doivent pas se rendre au suivant. Vidés et non retirés : un composant monté relit le sien.
export function oublierLaSession(): void {
  void queryClient.resetQueries({
    predicate: ({ queryKey }) => queryKey[0] === CLE_LISTES[0] || queryKey[0] === CLE_ARTICLE,
  });
}
