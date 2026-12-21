import type { ReactElement, ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook, screen } from "@testing-library/react";

import { queryClient } from "../lib/queryClient";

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
