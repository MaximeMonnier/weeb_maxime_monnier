import { useEffect, useId, useRef, useState } from "react";
import { useListePaginee } from "../../../hooks/useListePaginee";
import { apiFetch } from "../../../lib/api";
import { statutDe, toFormErrors } from "../../../lib/apiErrors";
import type { Commentaire } from "../../../types/commentaire";
import ErrorAlert from "../../ui/Alert/ErrorAlert";
import SuccessAlert from "../../ui/Alert/SuccessAlert";
import Button from "../../ui/Button/Button";
import HabillageListePaginee from "../../ui/Liste/HabillageListePaginee";
import Modal from "../../ui/Modal/Modal";
import SignatureArticle from "../Blog/SignatureArticle";
import FormCommentaire from "./FormCommentaire";

const COMMENTAIRE_MASQUE = "Le commentaire est masqué.";
const COMMENTAIRE_SUPPRIME =
  "Ce commentaire n'existe plus : il a été supprimé entre-temps.";

type ListeCommentairesProps = {
  articleId: number;
  // Le serveur tranche : ce drapeau ne fait que montrer ou cacher le bouton.
  peutMasquer?: boolean;
};

export default function ListeCommentaires({
  articleId,
  peutMasquer = false,
}: ListeCommentairesProps) {
  const { elements, pageSuivante, chargement, erreur, voirPlus, recharger, ajouter } =
    useListePaginee<Commentaire>(`/articles/${articleId}/comments/`);
  const [aMasquer, setAMasquer] = useState<Commentaire | null>(null);
  const [masquageEnCours, setMasquageEnCours] = useState(false);
  const [erreurDansLaFenetre, setErreurDansLaFenetre] = useState<string | null>(null);
  // Un objet neuf par masquage : deux fois le même message ramènent quand même le focus.
  const [issue, setIssue] = useState<{ succes: boolean; message: string } | null>(null);
  const titre = useRef<HTMLHeadingElement>(null);
  const prefixe = useId();

  // Le bouton cliqué part avec son commentaire : sans cela le focus tomberait sur la page.
  useEffect(() => {
    if (issue) titre.current?.focus();
  }, [issue]);

  function ouvrirLaConfirmation(commentaire: Commentaire) {
    setErreurDansLaFenetre(null);
    setIssue(null);
    setAMasquer(commentaire);
  }

  function terminer(succes: boolean, message: string) {
    setAMasquer(null);
    setIssue({ succes, message });
    recharger();
  }

  async function masquer(commentaire: Commentaire) {
    setMasquageEnCours(true);
    setErreurDansLaFenetre(null);
    try {
      await apiFetch(`/comments/${commentaire.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ is_hidden: true }),
      });
      terminer(true, COMMENTAIRE_MASQUE);
    } catch (err) {
      // Le 404 de Django est en anglais et ne dit pas pourquoi.
      if (statutDe(err) === 404) terminer(false, COMMENTAIRE_SUPPRIME);
      else setErreurDansLaFenetre(toFormErrors(err, []).formError);
    } finally {
      setMasquageEnCours(false);
    }
  }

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
      <SuccessAlert message={issue?.succes ? issue.message : null} />
      <ErrorAlert message={issue && !issue.succes ? issue.message : null} />
      <HabillageListePaginee
        nombre={elements?.length ?? null}
        messageSiVide="Aucun commentaire pour l'instant."
        libelleVoirPlus="Voir plus de commentaires"
        erreur={erreur}
        pageSuivante={pageSuivante}
        chargement={chargement}
        onVoirPlus={voirPlus}
      >
        <ul aria-busy={chargement} className="space-y-6">
          {elements?.map((commentaire) => (
            <li key={commentaire.id} className="border-b border-line pb-4">
              <SignatureArticle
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
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  aria-label={`Masquer le commentaire de ${commentaire.author}`}
                  // Deux commentaires du même auteur : le texte départage les boutons.
                  aria-describedby={`${prefixe}-${commentaire.id}`}
                  onClick={() => ouvrirLaConfirmation(commentaire)}
                >
                  Masquer
                </Button>
              )}
            </li>
          ))}
        </ul>
      </HabillageListePaginee>
      <FormCommentaire articleId={articleId} onCree={ajouter} />
      <Modal
        open={aMasquer !== null}
        title="Masquer le commentaire"
        onClose={() => setAMasquer(null)}
        // Le PATCH parti ne se rappelle pas : Échap reste muet jusqu'à la réponse.
        onCancel={(e) => {
          if (masquageEnCours) e.preventDefault();
        }}
      >
        <ErrorAlert message={erreurDansLaFenetre} />
        <p className="mb-6">
          Le commentaire de {aMasquer?.author} ne sera plus visible sur le site,
          et vous ne pourrez pas l'afficher de nouveau.
        </p>
        <div className="flex justify-end gap-4">
          <Button
            variant="outline"
            disabled={masquageEnCours}
            onClick={() => setAMasquer(null)}
          >
            Annuler
          </Button>
          <Button
            disabled={masquageEnCours}
            onClick={() => aMasquer && masquer(aMasquer)}
          >
            Masquer
          </Button>
        </div>
      </Modal>
    </section>
  );
}
