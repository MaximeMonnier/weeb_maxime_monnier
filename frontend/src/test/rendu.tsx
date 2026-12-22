import type { ReactElement, ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, renderHook, screen } from "@testing-library/react";

import { queryClient } from "../lib/queryClient";
import { clearTokens } from "../lib/tokens";
import { retablirLeReseau } from "./reseau";

// Le client unique de l'application : `couperLeReseau` vide son cache entre deux cas.
export function envelopperDuClient({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

export function rendre(ui: ReactElement) {
  return render(ui, { wrapper: envelopperDuClient });
}

export function rendreLeHook<R, P>(rappel: (props: P) => R, options?: { initialProps?: P }) {
  return renderHook(rappel, { wrapper: envelopperDuClient, ...options });
}

export const alerte = () => screen.getByRole("alert");

export function rangerLeCas() {
  cleanup();
  retablirLeReseau();
}

// Pour les cas qui posent des jetons.
export function rangerLeCasEtLeStockage() {
  rangerLeCas();
  // Le module des jetons retient la session ouverte : vider le stockage ne le lui dit pas.
  clearTokens();
  localStorage.clear();
}
