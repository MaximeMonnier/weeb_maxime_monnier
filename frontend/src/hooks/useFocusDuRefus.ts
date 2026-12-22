import { useCallback, useEffect, useRef } from "react";
import type { FieldErrors, FieldValues, Path, UseFormSetFocus } from "react-hook-form";
import { rendreLeFocus } from "../lib/focus";

type Champ = HTMLInputElement | HTMLTextAreaElement;

const estUnChamp = (n: unknown): n is Champ =>
  n instanceof HTMLInputElement || n instanceof HTMLTextAreaElement;

// L'ordre des erreurs suit le schéma ou l'API, pas la page : le focus va au champ que l'on lit en premier.
function premierDansLeDom(refs: unknown[]) {
  const champs = refs.flatMap((ref) => {
    if (estUnChamp(ref)) return [ref];
    // Cases et radios : RHF ne garde dans `ref` que `{ type, name }`, les éléments sont dans le document.
    const nom = (ref as { name?: unknown } | undefined)?.name;
    return typeof nom === "string" ? Array.from(document.getElementsByName(nom)).filter(estUnChamp) : [];
  });
  return champs.sort((a, b) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
  )[0];
}

type Options<T extends FieldValues> = {
  errors: FieldErrors<T>;
  isSubmitting: boolean;
  setFocus: UseFormSetFocus<T>;
};

export function useFocusDuRefus<T extends FieldValues>({
  errors,
  isSubmitting,
  setFocus,
}: Options<T>) {
  const focusAPoser = useRef(false);
  const focusARendre = useRef<Element | null>(null);
  const focusAvant = useRef<Element | null>(null);

  // Après chaque rendu, pas avant : l'erreur doit déjà être publiée, sinon rien n'en est annoncé.
  // Le fieldset de `SaisieVerrouillee` désactive les champs tant que l'envoi dure : ils refusent le focus.
  useEffect(() => {
    if (isSubmitting) return;
    if (focusAPoser.current) {
      const refuses = Object.entries(errors).filter(([nom]) => nom !== "root");
      if (refuses.length > 0) {
        focusAPoser.current = false;
        const refs = refuses.map(([, erreur]) => (erreur as { ref?: unknown } | undefined)?.ref);
        const premier = premierDansLeDom(refs);
        if (premier) setFocus(premier.name as Path<T>);
        else focusARendre.current = focusAvant.current;
      }
    }
    if (focusARendre.current) {
      rendreLeFocus(focusARendre.current);
      focusARendre.current = null;
    }
  });

  const oublier = useCallback(() => {
    focusAPoser.current = false;
  }, []);

  return {
    // Le focus ira au premier champ refusé, une fois son erreur rendue.
    viserLeRefus: () => {
      focusAPoser.current = true;
    },
    rendre: (element: Element | null) => {
      focusARendre.current = element;
    },
    oublier,
    // L'élément qui avait le focus à l'envoi le reprend si aucun champ refusé ne peut le prendre.
    noterLeDepart: (element: Element | null) => {
      focusAvant.current = element;
    },
  };
}
