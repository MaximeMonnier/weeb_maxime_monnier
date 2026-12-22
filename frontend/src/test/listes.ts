import { appelReseau } from "./reseau";

export type ElementDeListe = { id: number };

export const elementsDe = (...ids: number[]): ElementDeListe[] => ids.map((id) => ({ id }));

export const ids = (elements: ElementDeListe[] | null) => elements?.map((e) => e.id);

export const adressesAppelees = () =>
  appelReseau.mock.calls.map(([adresse]) => adresse as string);
