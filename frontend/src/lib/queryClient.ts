import { QueryClient } from "@tanstack/react-query";

// Un module et non un contexte : le cache se vide hors de React (`couperLeReseau`).
// Pas de reprise : un échec s'affiche tout de suite.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
  },
});
