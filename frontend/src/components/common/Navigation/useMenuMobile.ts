import { useEffect, useId, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

export function useMenuMobile() {
  const [ouvert, setOuvert] = useState(false);
  const id = useId();
  const bouton = useRef<HTMLButtonElement>(null);

  // Toute navigation le referme : lien suivi, page affichée comprise, ou retour arrière.
  const { key } = useLocation();
  const [cleAffichee, setCleAffichee] = useState(key);
  if (cleAffichee !== key) {
    setCleAffichee(key);
    setOuvert(false);
  }

  useEffect(() => {
    if (!ouvert) return;
    const surTouche = (evenement: KeyboardEvent) => {
      if (evenement.key !== "Escape") return;
      setOuvert(false);
      // Le focus était peut-être dans le menu, qui devient `inert` : il revient au bouton.
      bouton.current?.focus();
    };
    document.addEventListener("keydown", surTouche);
    return () => document.removeEventListener("keydown", surTouche);
  }, [ouvert]);

  const basculer = () => setOuvert((etat) => !etat);

  return { ouvert, basculer, bouton, id };
}
