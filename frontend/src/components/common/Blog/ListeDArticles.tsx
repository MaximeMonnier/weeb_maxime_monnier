import type { ArticleListItem } from "../../../types/article";
import HabillageListePaginee from "../../ui/Liste/HabillageListePaginee";
import ArticleCard from "./ArticleCard";

type ListeDArticlesProps = {
  articles: ArticleListItem[] | null;
  messageSiVide: string;
  erreur: string | null;
  resteUnePage: boolean;
  chargement: boolean;
  onVoirPlus: () => void;
  onReessayer: () => void;
};

export default function ListeDArticles({
  articles,
  messageSiVide,
  erreur,
  resteUnePage,
  chargement,
  onVoirPlus,
  onReessayer,
}: ListeDArticlesProps) {
  return (
    <HabillageListePaginee
      nombre={articles?.length ?? null}
      messageSiVide={messageSiVide}
      libelleVoirPlus="Voir plus d'articles"
      erreur={erreur}
      resteUnePage={resteUnePage}
      chargement={chargement}
      onVoirPlus={onVoirPlus}
      onReessayer={onReessayer}
    >
      <div
        aria-busy={chargement}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
      >
        {articles?.map((article) => (
          <ArticleCard key={article.id} article={article} />
        ))}
      </div>
    </HabillageListePaginee>
  );
}
