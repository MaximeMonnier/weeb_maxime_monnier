import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiFetch } from "../../../lib/api";
import { statutDe, toFormErrors } from "../../../lib/apiErrors";
import type { Commentaire } from "../../../types/commentaire";

const COMMENTAIRE_MASQUE = "Le commentaire est masqué.";

// `id` : celui du commentaire tranché.
type Issue = { id: number; succes: boolean; message: string | null };

// `recharger` relit la liste une fois le masquage tranché par le serveur.
export function useMasquage(recharger: () => void) {
  const [aMasquer, setAMasquer] = useState<Commentaire | null>(null);
  // Les commentaires dont le PATCH est parti : l'attente d'un autre ne grise pas la fenêtre ouverte.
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

  // Rappels du hook et non de `mutate` : chaque masquage en vol garde les siens, pas seulement le dernier.
  const masquage = useMutation({
    mutationFn: (commentaire: Commentaire) =>
      apiFetch(`/comments/${commentaire.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ is_hidden: true }),
      }),
    onMutate: (commentaire) => {
      setEnvoyes((avant) => [...avant, commentaire.id]);
      setErreur(null);
    },
    onSuccess: (_reponse, commentaire) => terminer(commentaire, true, COMMENTAIRE_MASQUE),
    onError: (err, commentaire) => {
      if (statutDe(err) === 404) {
        const { formError } = toFormErrors(err, [], { notFound: "commentaire" });
        terminer(commentaire, false, formError);
      } else if (fenetreEstCelleDe(commentaire)) {
        setErreur(toFormErrors(err, []).formError);
      } else {
        // Sa fenêtre est fermée ou porte un autre commentaire : le refus se lit au-dessus de la liste.
        setIssue({ id: commentaire.id, succes: false, message: toFormErrors(err, []).formError });
      }
    },
    onSettled: (_reponse, _erreur, commentaire) =>
      setEnvoyes((avant) => avant.filter((id) => id !== commentaire.id)),
  });

  function confirmer() {
    if (ouvert.current) masquage.mutate(ouvert.current);
  }

  // Le serveur a tranché : la liste se relit, mais la fenêtre d'un autre commentaire reste ouverte.
  function terminer(commentaire: Commentaire, succes: boolean, message: string | null) {
    if (fenetreEstCelleDe(commentaire)) annuler();
    setIssue({ id: commentaire.id, succes, message });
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
