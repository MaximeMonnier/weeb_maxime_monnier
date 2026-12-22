import { useContext, useEffect } from "react";
import { AnnonceAttente } from "../../../lib/annonceAttente";

// Le texte visible est masqué aux lecteurs d'écran : la région live du gabarit l'annonce à sa place.
export default function EnAttente() {
  const annoncer = useContext(AnnonceAttente);

  useEffect(() => {
    annoncer(1);
    return () => annoncer(-1);
  }, [annoncer]);

  return <p aria-hidden="true">Chargement…</p>;
}
