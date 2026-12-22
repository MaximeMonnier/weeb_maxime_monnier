import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useCategories } from "./useCategories";
import { apiFetch } from "../../../lib/api";
import { toFormErrors } from "../../../lib/apiErrors";
import { cleArticle, invaliderLesListes, oublierSiIntrouvable } from "../../../lib/queryClient";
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

// Monté à l'ouverture seulement : l'auteur qui ne modifie pas ne relit pas les catégories.
function FormulaireDeModification({
  article,
  onUpdated,
  onIntrouvable,
  ...liaison
}: ActionsDeLAuteurProps & LiaisonFormArticle & { onIntrouvable: () => void }) {
  const categories = useCategories();
  return (
    <FormArticle
      {...liaison}
      article={article}
      categories={categories ?? []}
      onUpdated={onUpdated}
      onIntrouvable={onIntrouvable}
    />
  );
}

export default function ActionsDeLAuteur({
  article,
  onUpdated,
}: ActionsDeLAuteurProps) {
  // Un objet neuf par ouverture : une réponse tardive ne referme pas la suivante. L'article y est
  // figé : relu pendant la saisie, il remonterait le formulaire et effacerait le texte.
  const [edition, setEdition] = useState<{ article: Article } | null>(null);
  const navigate = useNavigate();
  const client = useQueryClient();
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [introuvable, setIntrouvable] = useState(false);
  const aucuneFenetre = edition === null && !isConfirmingDelete;
  // Relu fenêtres fermées seulement : « Article introuvable » remplace la page une fois le message lu.
  useEffect(() => {
    if (!introuvable || !aucuneFenetre) return;
    void client.invalidateQueries({ queryKey: cleArticle(article.id) });
  }, [introuvable, aucuneFenetre, client, article.id]);
  // Le cache suit la suppression même si l'auteur a quitté la page entre-temps.
  const suppression = useMutation({
    mutationFn: (articleId: number) =>
      apiFetch<null>(`/articles/${articleId}/`, { method: "DELETE" }),
    onSuccess: (_reponse, articleId) => {
      invaliderLesListes();
      client.removeQueries({ queryKey: cleArticle(articleId) });
    },
    onError: (erreur) => {
      if (oublierSiIntrouvable(erreur)) setIntrouvable(true);
    },
  });
  const deleteError = suppression.error
    ? toFormErrors(suppression.error, [], { notFound: "article" }).formError
    : null;

  // Un refus a pu arriver fenêtre fermée.
  function ouvrirLaConfirmation() {
    if (!suppression.isPending) suppression.reset();
    setIsConfirmingDelete(true);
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
        <Button variant="outline" onClick={() => setEdition({ article })}>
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
              // Remonte une fenêtre rouverte sur l'article que l'envoi d'avant vient d'enregistrer.
              key={edition.article.updated_at}
              {...formulaire}
              article={edition.article}
              onIntrouvable={() => setIntrouvable(true)}
              onUpdated={(modifie) => {
                setEdition((courante) =>
                  courante === edition ? null : courante && { article: modifie },
                );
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
        onClose={() => setIsConfirmingDelete(false)}
      >
        La suppression est définitive : l'article ne pourra pas être récupéré.
      </ModalDeConfirmation>
    </>
  );
}
