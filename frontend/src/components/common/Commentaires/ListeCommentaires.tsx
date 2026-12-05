import { useListePaginee } from "../../../hooks/useListePaginee";
import type { Commentaire } from "../../../types/commentaire";
import ErrorAlert from "../../ui/Alert/ErrorAlert";
import BoutonVoirPlus from "../../ui/Button/BoutonVoirPlus";
import SignatureArticle from "../Blog/SignatureArticle";

type ListeCommentairesProps = {
  articleId: number;
};

export default function ListeCommentaires({ articleId }: ListeCommentairesProps) {
  const { elements, pageSuivante, chargement, erreur, voirPlus } =
    useListePaginee<Commentaire>(`/articles/${articleId}/comments/`);

  return (
    <section aria-labelledby="titre-commentaires" className="mt-12">
      <h2 id="titre-commentaires" className="text-2xl font-bold mb-6">
        Commentaires
      </h2>
      {elements === null && chargement && (
        <p role="status" className="text-ink-soft">
          Chargement…
        </p>
      )}
      {elements?.length === 0 && (
        <p className="text-ink-soft">Aucun commentaire pour l'instant.</p>
      )}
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
          </li>
        ))}
      </ul>
      <div className="mt-6">
        <ErrorAlert message={erreur} />
      </div>
      {pageSuivante !== null && (
        <BoutonVoirPlus chargement={chargement} onClick={voirPlus}>
          Voir plus de commentaires
        </BoutonVoirPlus>
      )}
    </section>
  );
}
