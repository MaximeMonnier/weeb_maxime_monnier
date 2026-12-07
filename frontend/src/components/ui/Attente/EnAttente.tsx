import { useContext, useEffect } from "react";
import { AnnonceAttente } from "../../../lib/annonceAttente";

// Le texte visible est masqué aux lecteurs d'écran : la région live du gabarit l'annonce à sa place.
export default function EnAttente() {
  const annoncer = useContext(AnnonceAttente);

  useEffect(() => {
    annoncer(true);
    return () => annoncer(false);
  }, [annoncer]);

  return <p aria-hidden="true">Chargement…</p>;
}
