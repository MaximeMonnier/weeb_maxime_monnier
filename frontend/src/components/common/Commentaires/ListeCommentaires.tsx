import { useListePaginee } from "../../../hooks/useListePaginee";
import type { Commentaire } from "../../../types/commentaire";
import HabillageListePaginee from "../../ui/Liste/HabillageListePaginee";
import SignatureArticle from "../Blog/SignatureArticle";
import FormCommentaire from "./FormCommentaire";

type ListeCommentairesProps = {
  articleId: number;
};

export default function ListeCommentaires({ articleId }: ListeCommentairesProps) {
  const { elements, pageSuivante, chargement, erreur, voirPlus, recharger } =
    useListePaginee<Commentaire>(`/articles/${articleId}/comments/`);

  return (
    <section aria-labelledby="titre-commentaires" className="mt-12">
      <h2 id="titre-commentaires" className="text-2xl font-bold mb-6">
        Commentaires
      </h2>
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
            </li>
          ))}
        </ul>
      </HabillageListePaginee>
      <FormCommentaire articleId={articleId} onCree={recharger} />
    </section>
  );
}
