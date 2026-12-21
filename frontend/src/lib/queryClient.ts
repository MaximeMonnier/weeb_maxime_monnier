import { QueryClient } from "@tanstack/react-query";

// Un module et non un contexte : `tokens.ts` vide les listes hors de React.
// Pas de reprise : un échec s'affiche tout de suite.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
  },
});

// Préfixe des clés des listes paginées : `useListePaginee` y ajoute l'adresse et l'entrée d'historique.
export const CLE_LISTES = ["liste"] as const;

export const cleDeListe = (url: string, entree: string | undefined) => [...CLE_LISTES, url, entree];

// Écrire ou supprimer un article les périme. Celles qui ne sont pas affichées sont retirées, page en
// vol comprise : périmée seulement, une page arrivée après l'écriture la rendrait à jour, et le
// retour arrière relirait toutes ses pages. Celle qui est affichée ne repart pas d'elle-même : sa
// page décide de la recharger (un brouillon, non).
export function invaliderLesListes(): void {
  queryClient.removeQueries({ queryKey: CLE_LISTES, type: "inactive" });
  void queryClient.invalidateQueries({ queryKey: CLE_LISTES, refetchType: "none" });
}

// Une session qui change : les listes du membre d'avant ne doivent pas se rendre au suivant.
// Vidées et non retirées : un composant monté reste branché sur sa requête, et relit la sienne.
export function oublierLesListes(): void {
  void queryClient.resetQueries({ queryKey: CLE_LISTES });
}
