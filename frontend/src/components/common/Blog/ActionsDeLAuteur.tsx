import { useRef, useState } from "react";
import { useCategories } from "../../../hooks/useCategories";
import { useNavigationSiMonte } from "../../../hooks/useNavigationSiMonte";
import { apiFetch } from "../../../lib/api";
import { statutDe, toFormErrors } from "../../../lib/apiErrors";
import { LIEN_BLOG } from "../../../lib/navigation";
import type { Article } from "../../../types/article";
import ErrorAlert from "../../ui/Alert/ErrorAlert";
import Button from "../../ui/Button/Button";
import Modal from "../../ui/Modal/Modal";
import FormArticle, { type PoigneeFormArticle } from "./FormArticle";
import { ARTICLE_SUPPRIME } from "./messages";

type ActionsDeLAuteurProps = {
  article: Article;
  onUpdated: (article: Article) => void;
};

type FormulaireDeModificationProps = {
  article: Article;
  onUpdated: (article: Article) => void;
  ref: React.Ref<PoigneeFormArticle>;
};

// Monté à l'ouverture seulement : l'auteur qui ne modifie pas ne relit pas les catégories.
function FormulaireDeModification({
  article,
  onUpdated,
  ref,
}: FormulaireDeModificationProps) {
  const categories = useCategories();
  return (
    <FormArticle
      ref={ref}
      article={article}
      categories={categories ?? []}
      onUpdated={onUpdated}
    />
  );
}

export default function ActionsDeLAuteur({
  article,
  onUpdated,
}: ActionsDeLAuteurProps) {
  // Un objet neuf par ouverture : la réponse d'une fenêtre fermée de force ne referme pas la suivante.
  const [edition, setEdition] = useState<object | null>(null);
  const formulaire = useRef<PoigneeFormArticle>(null);
  const navigate = useNavigationSiMonte();
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Vidé à l'ouverture : Chrome laisse un second Échap fermer pendant l'envoi, et le refus arrive après.
  function ouvrirLaConfirmation() {
    setDeleteError(null);
    setIsConfirmingDelete(true);
  }

  async function supprimer(articleId: number) {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await apiFetch<null>(`/articles/${articleId}/`, { method: "DELETE" });
      // replace : le retour arrière rouvrirait un article effacé.
      navigate(LIEN_BLOG.to, { replace: true });
    } catch (err) {
      setDeleteError(
        statutDe(err) === 404
          ? ARTICLE_SUPPRIME
          : toFormErrors(err, []).formError,
      );
      setIsDeleting(false);
    }
  }

  return (
    <>
      <div className="mt-8 flex gap-4">
        <Button variant="outline" onClick={() => setEdition({})}>
          Modifier
        </Button>
        <Button variant="outline" onClick={ouvrirLaConfirmation}>
          Supprimer
        </Button>
      </div>
      <Modal
        open={edition !== null}
        title="Modifier l'article"
        onClose={() => setEdition(null)}
        // Fermée en plein envoi, la fenêtre perdrait le refus.
        onCancel={(e) => {
          if (formulaire.current?.envoiEnCours()) e.preventDefault();
        }}
      >
        {/* Remonté à chaque ouverture : un brouillon abandonné ne revient pas. */}
        {edition && (
          <FormulaireDeModification
            // Un enregistrement venu d'une fenêtre fermée de force remonte la rouverte sur l'article à jour.
            key={article.updated_at}
            ref={formulaire}
            article={article}
            onUpdated={(modifie) => {
              setEdition((courante) => (courante === edition ? null : courante));
              onUpdated(modifie);
            }}
          />
        )}
      </Modal>
      <Modal
        open={isConfirmingDelete}
        title="Supprimer l'article"
        onClose={() => setIsConfirmingDelete(false)}
        // Le DELETE parti ne se rappelle pas : Échap reste muet jusqu'à la réponse.
        onCancel={(e) => {
          if (isDeleting) e.preventDefault();
        }}
      >
        <ErrorAlert message={deleteError} />
        <p className="mb-6">
          La suppression est définitive : l'article ne pourra pas être récupéré.
        </p>
        <div className="flex justify-end gap-4">
          <Button
            variant="outline"
            disabled={isDeleting}
            onClick={() => setIsConfirmingDelete(false)}
          >
            Annuler
          </Button>
          <Button disabled={isDeleting} onClick={() => supprimer(article.id)}>
            Supprimer
          </Button>
        </div>
      </Modal>
    </>
  );
}
