import type { ArticleListItem } from "../../../types/article";
import ErrorAlert from "../../ui/Alert/ErrorAlert";
import BoutonVoirPlus from "../../ui/Button/BoutonVoirPlus";
import ArticleCard from "./ArticleCard";

type ListeDArticlesProps = {
  articles: ArticleListItem[] | null;
  messageSiVide: string;
  erreur: string | null;
  pageSuivante: number | null;
  chargement: boolean;
  onVoirPlus: () => void;
};

export default function ListeDArticles({
  articles,
  messageSiVide,
  erreur,
  pageSuivante,
  chargement,
  onVoirPlus,
}: ListeDArticlesProps) {
  return (
    <>
      {articles === null && chargement && (
        <p role="status" className="text-ink-soft">
          Chargement…
        </p>
      )}
      {articles?.length === 0 && <p className="text-ink-soft">{messageSiVide}</p>}
      <div
        aria-busy={chargement}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
      >
        {articles?.map((article) => (
          <ArticleCard key={article.id} article={article} />
        ))}
      </div>
      <div className="mt-6">
        <ErrorAlert message={erreur} />
      </div>
      {pageSuivante !== null && (
        <BoutonVoirPlus chargement={chargement} onClick={onVoirPlus}>
          Voir plus d'articles
        </BoutonVoirPlus>
      )}
    </>
  );
}
