import { renderHook } from "@testing-library/react";

import { envelopperDuClient } from "./rendu";
import { appelReseau } from "./reseau";

export type Element = { id: number };

export const BASE = import.meta.env.VITE_API_URL;

export function rendreLeHook<R, P>(rappel: (props: P) => R, options?: { initialProps?: P }) {
  return renderHook(rappel, { wrapper: envelopperDuClient, ...options });
}

export const elementsDe = (...ids: number[]): Element[] => ids.map((id) => ({ id }));

export const ids = (elements: Element[] | null) => elements?.map((e) => e.id);

export const adressesAppelees = () =>
  appelReseau.mock.calls.map(([adresse]) => adresse as string);
