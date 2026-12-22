import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Markdown, { type Components } from "react-markdown";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../../lib/api";
import { statutDe, toFormErrors } from "../../lib/apiErrors";
import { LIEN_BLOG } from "../../lib/navigation";
import { cleArticle } from "../../lib/queryClient";
import { titulaire } from "../../lib/tokens";
import type { Article } from "../../types/article";
import Alert from "../../components/ui/Alert/Alert";
import EnAttente from "../../components/ui/Attente/EnAttente";
import TitreDOnglet from "../../components/ui/Title/TitreDOnglet";
import BoutonReessayer from "../../components/ui/Button/BoutonReessayer";
import { buttonClasses } from "../../components/ui/Button/buttonClasses";
import ActionsDeLAuteur from "../../components/common/Blog/ActionsDeLAuteur";
import MentionBrouillon from "../../components/common/Blog/MentionBrouillon";
import PucesCategories from "../../components/common/Blog/PucesCategories";
import Signature from "../../components/ui/Signature/Signature";
import ListeCommentaires from "../../components/common/Commentaires/ListeCommentaires";

// Le titre de la page est le seul h1 ; un lien posé par un membre n'engage pas le site.
const RENDU_DU_TEXTE: Components = {
  h1: "h2",
  a: ({ href, title, children }) => (
    <a href={href} title={title} rel="nofollow ugc">
      {children}
    </a>
  ),
};

function RetourAuxArticles() {
  return (
    <Link
      to={LIEN_BLOG.to}
      className={buttonClasses({ size: "cta" })}
    >
      Retour aux articles
    </Link>
  );
}

function ArticleIntrouvable() {
  return (
    <>
      <h1 className="text-2xl font-bold mb-4">Article introuvable</h1>
      <p className="text-ink-soft mb-6">
        Cet article n'existe pas ou n'est plus disponible : il a été retiré ou
        supprimé.
      </p>
      <RetourAuxArticles />
    </>
  );
}

const ArticleDetails = () => {
  const { id: saisi } = useParams();
  // `/articles/mine` tombe ici aussi : tout ce qui n'est pas un nombre est introuvable, sans appel.
  const id = saisi !== undefined && /^\d+$/.test(saisi) ? saisi : null;
  const client = useQueryClient();
  const { data: article, error, isError, isFetching, refetch } = useQuery({
    queryKey: cleArticle(id ?? ""),
    queryFn: () => apiFetch<Article>(`/articles/${id}/`),
    enabled: id !== null,
  });

  // Une session fermée laisse l'article à l'écran : quitté, il ne doit pas revenir par « Précédent ».
  const [ouvertParUnMembre] = useState(() => titulaire() !== null);
  useEffect(() => {
    if (!ouvertParUnMembre || id === null) return;
    return () => {
      if (titulaire() === null) client.removeQueries({ queryKey: cleArticle(id) });
    };
  }, [client, id, ouvertParUnMembre]);

  const introuvable = id === null || (isError && statutDe(error) === 404);
  // Le temps d'un « Réessayer », l'attente remplace l'écran de panne.
  const panne = isError && !introuvable && !isFetching;

  function contenu() {
    if (introuvable) return <ArticleIntrouvable />;
    if (panne) {
      return (
        <>
          <h1 className="text-2xl font-bold mb-4">Article indisponible</h1>
          <div className="flex flex-wrap gap-4">
            <BoutonReessayer onClick={() => void refetch()} />
            <RetourAuxArticles />
          </div>
        </>
      );
    }
    if (article === undefined || isError) return <EnAttente />;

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
          <ActionsDeLAuteur
            article={article}
            // Écrit sous la clé de l'article enregistré : un enregistrement tardif ne touche pas celui qui l'a remplacé.
            onUpdated={(modifie) => client.setQueryData(cleArticle(modifie.id), modifie)}
          />
        )}
        <ListeCommentaires articleId={article.id} peutMasquer={article.is_author} />
      </>
    );
  }

  // Dans l'ordre de `contenu()` : une panne ne garde pas le titre de l'article lu avant elle.
  function titreDOnglet() {
    if (introuvable) return "Article introuvable";
    if (panne) return "Article indisponible";
    if (article !== undefined && !isError) return article.title;
    return "Article";
  }

  return (
    <div className="container-custom">
      <TitreDOnglet>{titreDOnglet()}</TitreDOnglet>
      <Alert ton="erreur" message={panne ? toFormErrors(error, []).formError : null} />
      {contenu()}
    </div>
  );
};

export default ArticleDetails;
