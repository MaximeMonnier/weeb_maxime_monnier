import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { ChoixDeCouverture } from "../../../types/article";

// `enregistree` : l'image déjà portée par l'article. `onChange` : le formulaire marque le champ modifié.
export function useCouverture(
  enregistree: string | null | undefined,
  onChange: () => void,
) {
  const [image, setImage] = useState<ChoixDeCouverture>(null);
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
    setImage(fichier ? { fichier, apercu: URL.createObjectURL(fichier) } : null);
    onChange();
  }

  function vider() {
    setImage(enregistree ? "retiree" : null);
    if (champ.current) champ.current.value = "";
    onChange();
  }

  // Le bouton « Retirer » disparaît avec l'aperçu : sans focus déplacé, il se perdrait.
  function retirer() {
    vider();
    champ.current?.focus();
  }

  // L'image choisie, sinon celle de l'article tant qu'elle n'est pas retirée.
  const apercu = apercuChoisi ?? (image === "retiree" ? null : (enregistree ?? null));

  return { image, apercu, champ, choisir, retirer, vider };
}
