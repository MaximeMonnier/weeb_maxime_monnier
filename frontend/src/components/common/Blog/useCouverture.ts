import { useEffect, useRef, type ChangeEvent } from "react";
import type { ChoixDeCouverture } from "../../../types/article";

// `enregistree` : l'image déjà portée par l'article. `image` et `ecrire` : la valeur du formulaire et son écriture.
export function useCouverture(
  enregistree: string | null | undefined,
  image: ChoixDeCouverture,
  ecrire: (choix: ChoixDeCouverture) => void,
) {
  const champ = useRef<HTMLInputElement>(null);

  const apercuChoisi = image !== null && image !== "retiree" ? image.apercu : null;
  useEffect(
    () => () => {
      if (apercuChoisi) URL.revokeObjectURL(apercuChoisi);
    },
    [apercuChoisi],
  );

  function choisir(e: ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    ecrire(fichier ? { fichier, apercu: URL.createObjectURL(fichier) } : null);
  }

  function vider() {
    ecrire(enregistree ? "retiree" : null);
    if (champ.current) champ.current.value = "";
  }

  // Le bouton « Retirer » disparaît avec l'aperçu : sans focus déplacé, il se perdrait.
  function retirer() {
    vider();
    champ.current?.focus();
  }

  // L'image choisie, sinon celle de l'article tant qu'elle n'est pas retirée.
  const apercu = apercuChoisi ?? (image === "retiree" ? null : (enregistree ?? null));

  return { apercu, champ, choisir, retirer, vider };
}
