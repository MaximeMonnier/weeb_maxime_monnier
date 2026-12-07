import { createContext } from "react";

// Sans gabarit autour (une page rendue seule dans un test), l'annonce n'a pas d'effet.
export const AnnonceAttente = createContext<(enAttente: boolean) => void>(() => {});
