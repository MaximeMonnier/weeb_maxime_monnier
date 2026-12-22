import { useEffect, useId, useRef } from "react";
import { useListePaginee } from "../../../hooks/useListePaginee";
import { rendreLeFocus } from "../../../lib/focus";
import type { Commentaire } from "../../../types/commentaire";
import Alert from "../../ui/Alert/Alert";
import Button from "../../ui/Button/Button";
import HabillageListePaginee from "../../ui/Liste/HabillageListePaginee";
import ModalDeConfirmation from "../../ui/Modal/ModalDeConfirmation";
import Signature from "../../ui/Signature/Signature";
import FormCommentaire from "./FormCommentaire";
import { useAjouts } from "./useAjouts";
import { useMasquage } from "./useMasquage";

type ListeCommentairesProps = {
  articleId: number;
  // Le serveur tranche : ce drapeau ne fait que montrer ou cacher le bouton.
  peutMasquer?: boolean;
};

export default function ListeCommentaires({
  articleId,
  peutMasquer = false,
}: ListeCommentairesProps) {
  const {
    elements: lus,
    resteUnePage,
    chargement,
    erreur,
    voirPlus,
    recharger: relire,
  } = useListePaginee<Commentaire>(`/articles/${articleId}/comments/`);
  const { elements, ajouter, recharger } = useAjouts(lus, relire);
  const { aMasquer, enCours, erreur: erreurDansLaFenetre, issue, demander, annuler, confirmer } =
    useMasquage(recharger);
  const titre = useRef<HTMLHeadingElement>(null);
  const prefixe = useId();

  // Le bouton cliqué part avec son commentaire : sans cela le focus tomberait sur la page.
  // Une réponse tardive ne l'enlève pas à qui l'a placé ailleurs.
  useEffect(() => {
    if (!issue) return;
    const actif = document.activeElement;
    // Une ligne partie à la fermeture (page 2 et au-delà) laisse le focus dans la fenêtre fermée.
    if (actif?.id === `${prefixe}-masquer-${issue.id}` || actif?.closest("dialog:not([open])")) {
      titre.current?.focus();
    } else rendreLeFocus(titre.current);
  }, [issue, prefixe]);

  return (
    <section aria-labelledby="titre-commentaires" className="mt-12">
      <h2
        id="titre-commentaires"
        ref={titre}
        tabIndex={-1}
        className="text-2xl font-bold mb-6"
      >
        Commentaires
      </h2>
      <Alert ton="succes" message={issue?.succes ? issue.message : null} />
      <Alert ton="erreur" message={issue && !issue.succes ? issue.message : null} />
      <HabillageListePaginee
        nombre={elements?.length ?? null}
        messageSiVide="Aucun commentaire pour l'instant."
        libelleVoirPlus="Voir plus de commentaires"
        erreur={erreur}
        resteUnePage={resteUnePage}
        chargement={chargement}
        onVoirPlus={voirPlus}
        onReessayer={recharger}
      >
        <ul aria-busy={chargement} className="space-y-6">
          {elements?.map((commentaire) => (
            <li key={commentaire.id} className="border-b border-line pb-4">
              <Signature
                auteur={commentaire.author}
                date={commentaire.created_at}
                className="text-ink-faint text-sm mb-2"
              />
              {/* Texte simple : ni Markdown ni HTML, un lien collé reste du texte. */}
              <p id={`${prefixe}-${commentaire.id}`} className="whitespace-pre-line">
                {commentaire.content}
              </p>
              {peutMasquer && (
                <Button
                  id={`${prefixe}-masquer-${commentaire.id}`}
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  aria-label={`Masquer le commentaire de ${commentaire.author}`}
                  // Deux commentaires du même auteur : le texte départage les boutons.
                  aria-describedby={`${prefixe}-${commentaire.id}`}
                  onClick={() => demander(commentaire)}
                >
                  Masquer
                </Button>
              )}
            </li>
          ))}
        </ul>
      </HabillageListePaginee>
      <FormCommentaire articleId={articleId} onCree={ajouter} />
      <ModalDeConfirmation
        open={aMasquer !== null}
        title="Masquer le commentaire"
        action="Masquer"
        erreur={erreurDansLaFenetre}
        enCours={enCours}
        onConfirmer={confirmer}
        onClose={annuler}
      >
        Le commentaire de {aMasquer?.author} ne sera plus visible sur le site,
        et vous ne pourrez pas l'afficher de nouveau.
      </ModalDeConfirmation>
    </section>
  );
}
