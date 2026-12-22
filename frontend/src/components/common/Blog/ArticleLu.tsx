import Markdown, { type Components } from "react-markdown";
import type { Article } from "../../../types/article";
import Signature from "../../ui/Signature/Signature";
import ListeCommentaires from "../Commentaires/ListeCommentaires";
import ActionsDeLAuteur from "./ActionsDeLAuteur";
import MentionBrouillon from "./MentionBrouillon";
import PucesCategories from "./PucesCategories";

// Le titre de la page est le seul h1 ; un lien posé par un membre n'engage pas le site.
const RENDU_DU_TEXTE: Components = {
  h1: "h2",
  a: ({ href, title, children }) => (
    <a href={href} title={title} rel="nofollow ugc">
      {children}
    </a>
  ),
};

type ArticleLuProps = {
  article: Article;
  onUpdated: (article: Article) => void;
};

export default function ArticleLu({ article, onUpdated }: ArticleLuProps) {
  return (
    <>
      {article.cover && (
        <img
          src={article.cover}
          alt=""
          className="aspect-video w-full object-cover rounded-lg mb-6"
        />
      )}
      <h1 className="text-3xl font-bold mb-4">{article.title}</h1>
      <Signature
        auteur={article.author}
        date={article.created_at}
        className="text-ink-faint text-sm mb-4"
      />
      <PucesCategories categories={article.categories} className="mb-4" />
      <MentionBrouillon status={article.status} className="mb-4" />
      <div className="prose prose-theme">
        <Markdown disallowedElements={["img"]} components={RENDU_DU_TEXTE}>
          {article.content}
        </Markdown>
      </div>
      {article.is_author && (
        <ActionsDeLAuteur article={article} onUpdated={onUpdated} />
      )}
      <ListeCommentaires articleId={article.id} peutMasquer={article.is_author} />
    </>
  );
}
