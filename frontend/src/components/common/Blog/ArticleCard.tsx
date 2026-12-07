import type { ArticleListItem } from "../../../types/article";
import Markdown from "react-markdown";
import { Link } from "react-router-dom";
import { cx } from "../../../lib/cx";
import { CHEMINS } from "../../../lib/navigation";
import { sansMarqueCoupee } from "./extrait";
import MentionBrouillon from "./MentionBrouillon";
import PucesCategories from "./PucesCategories";
import SignatureArticle from "./SignatureArticle";

type ArticleCardProps = {
  article: ArticleListItem;
};

export default function ArticleCard({ article }: ArticleCardProps) {
  return (
    <article className="relative h-full bg-surface-alt rounded-lg shadow-xl overflow-hidden border border-line">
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
        <h2 className="text-lg font-semibold mb-2">
          {/* Lien étiré sur la carte : les puces, au-dessus, restent cliquables sans lien imbriqué. */}
          <Link
            to={CHEMINS.article(article.id)}
            className="after:absolute after:inset-0"
          >
            {article.title}
          </Link>
        </h2>
        <MentionBrouillon status={article.status} className="mb-2" />
        <SignatureArticle
          auteur={article.author}
          date={article.created_at}
          className={cx(
            "text-ink-faint text-sm",
            article.categories.length > 0 ? "mb-2" : "mb-4",
          )}
        />
        <PucesCategories categories={article.categories} className="mb-4" />
        <p className="text-ink-soft">
          <Markdown allowedElements={[]} unwrapDisallowed>
            {article.excerpt_truncated
              ? sansMarqueCoupee(article.excerpt)
              : article.excerpt}
          </Markdown>
          {article.excerpt_truncated && "..."}
        </p>
      </div>
    </article>
  );
}
