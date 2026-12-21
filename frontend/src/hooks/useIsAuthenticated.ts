import { useSyncExternalStore } from "react";

import { sessionOuverte, subscribeToTokens } from "../lib/tokens";

// Sans effet : une page rechargée n'affiche pas un instant l'état déconnecté.
// L'expiration en cours de visite se voit au rendu suivant, sans minuterie.
export function useIsAuthenticated(): boolean {
  return useSyncExternalStore(subscribeToTokens, sessionOuverte);
}
