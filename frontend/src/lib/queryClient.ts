import { QueryClient } from "@tanstack/react-query";

// Un module et non un contexte : `tokens.ts` pourra vider le cache à la déconnexion.
// Pas de reprise : un échec s'affiche tout de suite.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
  },
});
