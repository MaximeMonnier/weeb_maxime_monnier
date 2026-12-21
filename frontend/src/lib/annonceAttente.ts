import { createContext } from "react";

// +1 quand une attente commence, -1 quand elle finit : la fin de l'une n'efface pas l'annonce d'une
// autre encore en cours. Sans gabarit autour (une page rendue seule dans un test), rien n'est annoncé.
export const AnnonceAttente = createContext<(ecart: 1 | -1) => void>(() => {});
