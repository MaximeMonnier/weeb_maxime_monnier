import { useSyncExternalStore } from "react";

import { getRefreshToken, subscribeToTokens } from "../lib/tokens";

// Le jeton d'accès expire en 15 minutes : seul le refresh dit qu'une session est ouverte.
function aUneSession(): boolean {
  return getRefreshToken() !== null;
}

// Sans effet : une page rechargée n'affiche pas un instant l'état déconnecté.
export function useIsAuthenticated(): boolean {
  return useSyncExternalStore(subscribeToTokens, aUneSession);
}
