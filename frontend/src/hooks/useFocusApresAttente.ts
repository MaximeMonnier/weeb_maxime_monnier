import { useLayoutEffect, useRef, type RefObject } from "react";
import { rendreLeFocus } from "../lib/focus";

// Pour le bouton désactivé pendant l'attente : il reprend, à la réponse, le focus qu'il a perdu.
// `repli` : un élément toujours monté, qui le reçoit si la réponse retire le bouton.
export function useFocusApresAttente(
  enAttente: boolean,
  repli?: RefObject<HTMLElement | null>,
) {
  const bouton = useRef<HTMLButtonElement>(null);

  // `useLayoutEffect` : le navigateur retire le focus à l'affichage suivant, il faut le lire avant.
  useLayoutEffect(() => {
    const avant = bouton.current;
    const secours = repli?.current ?? null;
    if (!enAttente || document.activeElement !== avant) return;
    // Sans défiler : « Voir plus » a reculé, et l'écran sauterait la page qui vient d'arriver.
    return () => {
      rendreLeFocus(avant, { preventScroll: true });
      // Sans effet si le bouton l'a repris ; retiré encore désactivé, il le refuse.
      rendreLeFocus(secours, { preventScroll: true });
    };
  }, [enAttente, repli]);

  return bouton;
}
