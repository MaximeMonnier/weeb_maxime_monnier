import { useState } from "react";
import { useListePaginee } from "../../../hooks/useListePaginee";
import { apiFetch } from "../../../lib/api";
import { toFormErrors } from "../../../lib/apiErrors";
import type { Commentaire } from "../../../types/commentaire";
import ErrorAlert from "../../ui/Alert/ErrorAlert";
import Button from "../../ui/Button/Button";
import HabillageListePaginee from "../../ui/Liste/HabillageListePaginee";
import SignatureArticle from "../Blog/SignatureArticle";
import FormCommentaire from "./FormCommentaire";

type ListeCommentairesProps = {
  articleId: number;
  // Le serveur tranche : ce drapeau ne fait que montrer ou cacher le bouton.
  peutMasquer?: boolean;
};

export default function ListeCommentaires({
  articleId,
  peutMasquer = false,
}: ListeCommentairesProps) {
  const { elements, pageSuivante, chargement, erreur, voirPlus, recharger } =
    useListePaginee<Commentaire>(`/articles/${articleId}/comments/`);
  const [masquageEnCours, setMasquageEnCours] = useState(false);
  const [erreurDeMasquage, setErreurDeMasquage] = useState<string | null>(null);

  async function masquer(commentaire: Commentaire) {
    setMasquageEnCours(true);
    setErreurDeMasquage(null);
    try {
      await apiFetch(`/comments/${commentaire.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ is_hidden: true }),
      });
      recharger();
    } catch (err) {
      setErreurDeMasquage(toFormErrors(err, []).formError);
    } finally {
      setMasquageEnCours(false);
    }
  }

  return (
    <section aria-labelledby="titre-commentaires" className="mt-12">
      <h2 id="titre-commentaires" className="text-2xl font-bold mb-6">
        Commentaires
      </h2>
      <ErrorAlert message={erreurDeMasquage} />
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
              <p className="whitespace-pre-line">{commentaire.content}</p>
              {peutMasquer && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  disabled={masquageEnCours}
                  aria-label={`Masquer le commentaire de ${commentaire.author}`}
                  onClick={() => masquer(commentaire)}
                >
                  Masquer
                </Button>
              )}
            </li>
          ))}
        </ul>
      </HabillageListePaginee>
      <FormCommentaire articleId={articleId} onCree={recharger} />
    </section>
  );
}
