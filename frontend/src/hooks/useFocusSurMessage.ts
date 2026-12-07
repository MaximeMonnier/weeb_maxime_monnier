import { useEffect, useRef } from "react";
import { rendreLeFocus } from "../lib/focus";

// Pour le message qui remplace un formulaire : le bouton disparu emporte le focus.
export function useFocusSurMessage(actif: boolean, message: React.ReactNode) {
  const paragraphe = useRef<HTMLParagraphElement>(null);
  // La présence, pas le contenu : un message en JSX change d'identité à chaque rendu.
  const present = Boolean(message);

  useEffect(() => {
    if (actif && present) rendreLeFocus(paragraphe.current);
  }, [actif, present]);

  return { ref: paragraphe, tabIndex: actif ? -1 : undefined };
}
