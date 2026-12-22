import { CHEMINS, LIEN_MES_ARTICLES } from "../../../lib/navigation";
import type { Article } from "../../../types/article";
import Alert from "../../ui/Alert/Alert";
import TextLink from "../Navigation/TextLink";

type AnnonceDeLArticleProps = {
  article: Article | null;
};

export default function AnnonceDeLArticle({ article }: AnnonceDeLArticleProps) {
  return (
    <Alert
      ton="succes"
      message={
        article &&
        (article.status === "draft" ? (
          <>
            Brouillon enregistré, visible de vous seul dans{" "}
            <TextLink to={LIEN_MES_ARTICLES.to} className="underline">
              {LIEN_MES_ARTICLES.label}
            </TextLink>
            .
          </>
        ) : (
          <>
            Article publié :{" "}
            <TextLink to={CHEMINS.article(article.id)} className="underline">
              {article.title}
            </TextLink>
          </>
        ))
      }
    />
  );
}
