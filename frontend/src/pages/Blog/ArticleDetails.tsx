import { useEffect, useState } from "react";
import Markdown, { type Components } from "react-markdown";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../../lib/api";
import { statutDe, toFormErrors } from "../../lib/apiErrors";
import { LIEN_BLOG } from "../../lib/navigation";
import type { Article } from "../../types/article";
import Alert from "../../components/ui/Alert/Alert";
import EnAttente from "../../components/ui/Attente/EnAttente";
import TitreDOnglet from "../../components/ui/Title/TitreDOnglet";
import { buttonClasses } from "../../components/ui/Button/buttonClasses";
import ActionsDeLAuteur from "../../components/common/Blog/ActionsDeLAuteur";
import MentionBrouillon from "../../components/common/Blog/MentionBrouillon";
import PucesCategories from "../../components/common/Blog/PucesCategories";
import Signature from "../../components/ui/Signature/Signature";
import ListeCommentaires from "../../components/common/Commentaires/ListeCommentaires";

// L'id comparé à celui de l'URL évite de remettre l'état à zéro dans l'effet.
type Resultat = { id: string } & (
  | { statut: "article"; article: Article }
  | { statut: "introuvable" }
  | { statut: "erreur"; message: string | null }
);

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
  const [resultat, setResultat] = useState<Resultat | null>(null);

  useEffect(() => {
    if (id === null) return;

    // Pas d'AbortController : sa DOMException passerait pour une panne réseau.
    let obsolete = false;

    apiFetch<Article>(`/articles/${id}/`)
      .then((article) => {
        if (!obsolete) setResultat({ id, statut: "article", article });
      })
      .catch((err: unknown) => {
        if (obsolete) return;
        if (statutDe(err) === 404) {
          setResultat({ id, statut: "introuvable" });
        } else {
          setResultat({
            id,
            statut: "erreur",
            message: toFormErrors(err, []).formError,
          });
        }
      });

    return () => {
      obsolete = true;
    };
  }, [id]);

  const recu = resultat?.id === id ? resultat : null;

  function contenu() {
    if (id === null) return <ArticleIntrouvable />;
    if (recu === null) return <EnAttente />;
    if (recu.statut === "introuvable") return <ArticleIntrouvable />;
    if (recu.statut === "erreur") return <RetourAuxArticles />;

    return (
      <>
        {recu.article.cover && (
          <img
            src={recu.article.cover}
            alt=""
            className="aspect-video w-full object-cover rounded-lg mb-6"
          />
        )}
        <h1 className="text-3xl font-bold mb-4">{recu.article.title}</h1>
        <Signature
          auteur={recu.article.author}
          date={recu.article.created_at}
          className="text-ink-faint text-sm mb-4"
        />
        <PucesCategories
          categories={recu.article.categories}
          className="mb-4"
        />
        <MentionBrouillon status={recu.article.status} className="mb-4" />
        <div className="prose prose-theme">
          <Markdown disallowedElements={["img"]} components={RENDU_DU_TEXTE}>
            {recu.article.content}
          </Markdown>
        </div>
        {recu.article.is_author && (
          <ActionsDeLAuteur
            article={recu.article}
            // Un enregistrement tardif ne touche que son article, pas celui qui l'a remplacé.
            onUpdated={(article) =>
              setResultat((avant) =>
                avant?.id === recu.id ? { ...recu, article } : avant,
              )
            }
          />
        )}
        <ListeCommentaires
          articleId={recu.article.id}
          peutMasquer={recu.article.is_author}
        />
      </>
    );
  }

  function titreDOnglet() {
    if (recu?.statut === "article") return recu.article.title;
    if (id === null || recu?.statut === "introuvable") return "Article introuvable";
    return "Article";
  }

  return (
    <div className="container-custom">
      <TitreDOnglet>{titreDOnglet()}</TitreDOnglet>
      <Alert ton="erreur" message={recu?.statut === "erreur" ? recu.message : null} />
      {contenu()}
    </div>
  );
};

export default ArticleDetails;
