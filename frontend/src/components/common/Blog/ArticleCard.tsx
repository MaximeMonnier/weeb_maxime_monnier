import type { ArticleListItem } from "../../../types/article";
import Markdown from "react-markdown";
import { Link } from "react-router-dom";
import { CHEMINS } from "../../../lib/navigation";
import MentionBrouillon from "./MentionBrouillon";
import SignatureArticle from "./SignatureArticle";

type ArticleCardProps = {
  article: ArticleListItem;
};

export default function ArticleCard({ article }: ArticleCardProps) {
  return (
    <Link to={CHEMINS.article(article.id)}>
      <div className="h-full bg-surface-alt rounded-lg shadow-xl overflow-hidden border border-line">
        {/* Cadre vide de même ratio : les textes d'une rangée démarrent à la même hauteur. */}
        {article.cover ? (
          <img
            src={article.cover}
            alt=""
            loading="lazy"
            className="aspect-video w-full object-cover"
          />
        ) : (
          <div className="aspect-video bg-surface-hover" />
        )}
        <div className="p-4">
          <h3 className="text-lg font-semibold mb-2">{article.title}</h3>
          {article.status === "draft" && <MentionBrouillon className="mb-2" />}
          <SignatureArticle
            auteur={article.author}
            date={article.created_at}
            className="text-ink-faint text-sm mb-4"
          />
          <p className="text-ink-soft">
            <Markdown allowedElements={[]} unwrapDisallowed>
              {article.excerpt}
            </Markdown>
            {article.excerpt_truncated && "..."}
          </p>
        </div>
      </div>
    </Link>
  );
}
