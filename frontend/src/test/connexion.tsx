import { useLocation } from "react-router-dom";

import { cheminDOrigine } from "../lib/navigation";

// Montre où la connexion renverrait le visiteur, lu comme le lit la vraie page.
export function PageDeConnexion() {
  return <p>Retour vers {cheminDOrigine(useLocation().state)}</p>;
}
