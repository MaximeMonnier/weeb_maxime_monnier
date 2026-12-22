import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useCategories } from "./useCategories";
import { apiFetch } from "../../../lib/api";
import { statutDe, toFormErrors } from "../../../lib/apiErrors";
import { cleArticle, invaliderLesListes } from "../../../lib/queryClient";
import { LIEN_BLOG } from "../../../lib/navigation";
import type { Article } from "../../../types/article";
import Button from "../../ui/Button/Button";
import ModalDeConfirmation from "../../ui/Modal/ModalDeConfirmation";
import FormArticle, { type LiaisonFormArticle } from "./FormArticle";
import ModaleFormArticle from "./ModaleFormArticle";

type ActionsDeLAuteurProps = {
  article: Article;
  onUpdated: (article: Article) => void;
};

type FormulaireDeModificationProps = LiaisonFormArticle & {
  article: Article;
  onUpdated: (article: Article) => void;
};

// Monté à l'ouverture seulement : l'auteur qui ne modifie pas ne relit pas les catégories.
function FormulaireDeModification({
  article,
  onUpdated,
  ...liaison
}: FormulaireDeModificationProps) {
  const categories = useCategories();
  return (
    <FormArticle
      {...liaison}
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
  const navigate = useNavigate();
  const client = useQueryClient();
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  // Le cache suit la suppression même si l'auteur a quitté la page entre-temps.
  const suppression = useMutation({
    mutationFn: (articleId: number) =>
      apiFetch<null>(`/articles/${articleId}/`, { method: "DELETE" }),
    onSuccess: (_reponse, articleId) => {
      invaliderLesListes();
      client.removeQueries({ queryKey: cleArticle(articleId) });
    },
    // Déjà supprimé ailleurs : les listes le montrent encore.
    onError: (erreur) => {
      if (statutDe(erreur) === 404) invaliderLesListes();
    },
  });
  const deleteError = suppression.error
    ? toFormErrors(suppression.error, [], { notFound: "article" }).formError
    : null;

  // Vidé à l'ouverture : Chrome laisse un second Échap fermer pendant l'envoi, et le refus arrive après.
  function ouvrirLaConfirmation() {
    if (!suppression.isPending) suppression.reset();
    setIsConfirmingDelete(true);
  }

  // Relu à la fermeture seulement : « Article introuvable » remplace la page une fois le message lu.
  function fermerLaConfirmation() {
    setIsConfirmingDelete(false);
    if (statutDe(suppression.error) === 404) {
      void client.invalidateQueries({ queryKey: cleArticle(article.id) });
    }
  }

  function supprimer(articleId: number) {
    // `onSuccess` de `mutate` n'est plus appelé une fois le composant démonté : qui a quitté la page y reste.
    // replace : le retour arrière rouvrirait un article effacé.
    suppression.mutate(articleId, {
      onSuccess: () => navigate(LIEN_BLOG.to, { replace: true }),
    });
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
      <ModaleFormArticle
        open={edition !== null}
        title="Modifier l'article"
        onClose={() => setEdition(null)}
      >
        {(formulaire) =>
          // Remonté à chaque ouverture : une saisie abandonnée ne revient pas.
          edition && (
            <FormulaireDeModification
              // Un enregistrement venu d'une fenêtre fermée de force remonte la rouverte sur l'article à jour.
              key={article.updated_at}
              {...formulaire}
              article={article}
              onUpdated={(modifie) => {
                setEdition((courante) => (courante === edition ? null : courante));
                onUpdated(modifie);
              }}
            />
          )
        }
      </ModaleFormArticle>
      <ModalDeConfirmation
        open={isConfirmingDelete}
        title="Supprimer l'article"
        action="Supprimer"
        erreur={deleteError}
        enCours={suppression.isPending}
        onConfirmer={() => supprimer(article.id)}
        onClose={fermerLaConfirmation}
      >
        La suppression est définitive : l'article ne pourra pas être récupéré.
      </ModalDeConfirmation>
    </>
  );
}
