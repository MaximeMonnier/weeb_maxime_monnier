import { useRef, useState } from "react";
import { apiFetch } from "../lib/api";
import { statutDe, toFormErrors } from "../lib/apiErrors";
import type { Commentaire } from "../types/commentaire";

const COMMENTAIRE_MASQUE = "Le commentaire est masqué.";
const COMMENTAIRE_SUPPRIME =
  "Ce commentaire n'existe plus : il a été supprimé entre-temps.";

type Issue = { succes: boolean; message: string | null };

// `recharger` relit la liste une fois le masquage tranché par le serveur.
export function useMasquage(recharger: () => void) {
  const [aMasquer, setAMasquer] = useState<Commentaire | null>(null);
  // Les commentaires dont le PATCH est parti : la réponse d'un autre ne grise pas la fenêtre ouverte.
  const [envoyes, setEnvoyes] = useState<readonly number[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  // Un objet neuf par masquage : deux fois le même message ramènent quand même le focus.
  const [issue, setIssue] = useState<Issue | null>(null);
  // La fenêtre ouverte à l'instant : une réponse tardive ne peut pas la lire dans l'état qu'elle a capturé.
  const ouvert = useRef<Commentaire | null>(null);

  const fenetreEstCelleDe = (commentaire: Commentaire) =>
    ouvert.current?.id === commentaire.id;

  function demander(commentaire: Commentaire) {
    setErreur(null);
    setIssue(null);
    ouvert.current = commentaire;
    setAMasquer(commentaire);
  }

  function annuler() {
    ouvert.current = null;
    setAMasquer(null);
  }

  async function confirmer() {
    const commentaire = ouvert.current;
    if (!commentaire) return;
    setEnvoyes((avant) => [...avant, commentaire.id]);
    setErreur(null);
    try {
      await apiFetch(`/comments/${commentaire.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ is_hidden: true }),
      });
      terminer(commentaire, { succes: true, message: COMMENTAIRE_MASQUE });
    } catch (err) {
      if (statutDe(err) === 404) {
        terminer(commentaire, { succes: false, message: COMMENTAIRE_SUPPRIME });
      } else if (fenetreEstCelleDe(commentaire)) {
        setErreur(toFormErrors(err, []).formError);
      } else {
        // Sa fenêtre est fermée ou porte un autre commentaire : le refus se lit au-dessus de la liste.
        setIssue({ succes: false, message: toFormErrors(err, []).formError });
      }
    } finally {
      setEnvoyes((avant) => avant.filter((id) => id !== commentaire.id));
    }
  }

  // Le serveur a tranché : la liste se relit, mais la fenêtre d'un autre commentaire reste ouverte.
  function terminer(commentaire: Commentaire, resultat: Issue) {
    if (fenetreEstCelleDe(commentaire)) annuler();
    setIssue(resultat);
    recharger();
  }

  return {
    aMasquer,
    enCours: aMasquer !== null && envoyes.includes(aMasquer.id),
    erreur,
    issue,
    demander,
    annuler,
    confirmer,
  };
}
