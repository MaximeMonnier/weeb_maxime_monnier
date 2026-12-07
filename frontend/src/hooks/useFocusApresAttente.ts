import { useLayoutEffect, useRef } from "react";
import { rendreLeFocus } from "../lib/focus";

// Pour le bouton désactivé pendant l'attente : il reprend, à la réponse, le focus qu'il a perdu.
export function useFocusApresAttente(enAttente: boolean) {
  const bouton = useRef<HTMLButtonElement>(null);

  // `useLayoutEffect` : le navigateur retire le focus à l'affichage suivant, il faut le lire avant.
  useLayoutEffect(() => {
    const avant = bouton.current;
    if (!enAttente || document.activeElement !== avant) return;
    // Sans défiler : « Voir plus » a reculé, et l'écran sauterait la page qui vient d'arriver.
    return () => rendreLeFocus(avant, { preventScroll: true });
  }, [enAttente]);

  return bouton;
}
