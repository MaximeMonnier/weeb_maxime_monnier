import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../../lib/api";
import { statutDe, toFormErrors } from "../../lib/apiErrors";
import { rendreLeFocus } from "../../lib/focus";
import { LIEN_BLOG } from "../../lib/navigation";
import { cleArticle } from "../../lib/queryClient";
import { subscribeToTokens, titulaire } from "../../lib/tokens";
import type { Article } from "../../types/article";
import Alert from "../../components/ui/Alert/Alert";
import EnAttente from "../../components/ui/Attente/EnAttente";
import TitreDOnglet from "../../components/ui/Title/TitreDOnglet";
import BoutonReessayer from "../../components/ui/Button/BoutonReessayer";
import { buttonClasses } from "../../components/ui/Button/buttonClasses";
import ArticleLu from "../../components/common/Blog/ArticleLu";

// Les titres d'onglet des écrans qui n'ont pas d'article à nommer.
const TITRES = {
  introuvable: "Article introuvable",
  panne: "Article indisponible",
  attente: "Article",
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

function ArticleEnPanne({ onReessayer }: { onReessayer: () => void }) {
  return (
    <>
      <h1 className="text-2xl font-bold mb-4">Article indisponible</h1>
      <div className="flex flex-wrap gap-4">
        <BoutonReessayer onClick={onReessayer} />
        <RetourAuxArticles />
      </div>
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
  // `vuParUnMembre` : dès l'ouverture, ou connecté depuis dans un autre onglet.
  const membre = useSyncExternalStore(subscribeToTokens, titulaire);
  const [vuParUnMembre, setVuParUnMembre] = useState(membre !== null);
  if (membre !== null && !vuParUnMembre) setVuParUnMembre(true);
  useEffect(() => {
    if (!vuParUnMembre || id === null) return;
    return () => {
      if (titulaire() === null) client.removeQueries({ queryKey: cleArticle(id) });
    };
  }, [client, id, vuParUnMembre]);

  // Le temps d'un « Réessayer », l'attente remplace la panne ; une panne ne garde rien de l'article lu avant elle.
  function lire() {
    if (id === null || (isError && statutDe(error) === 404)) {
      return { etat: "introuvable" } as const;
    }
    if (isError && !isFetching) return { etat: "panne" } as const;
    if (article === undefined || isError) return { etat: "attente" } as const;
    return { etat: "lu", article } as const;
  }
  const lecture = lire();

  // Un écran remplacé (« Réessayer », article supprimé) emporte le bouton qui avait le focus.
  const conteneur = useRef<HTMLDivElement>(null);
  const etatAffiche = useRef(lecture.etat);
  useEffect(() => {
    const avant = etatAffiche.current;
    etatAffiche.current = lecture.etat;
    if (avant !== lecture.etat && avant !== "attente") rendreLeFocus(conteneur.current);
  }, [lecture.etat]);

  return (
    <div ref={conteneur} tabIndex={-1} className="container-custom outline-none">
      <TitreDOnglet>
        {lecture.etat === "lu" ? lecture.article.title : TITRES[lecture.etat]}
      </TitreDOnglet>
      <Alert
        ton="erreur"
        message={lecture.etat === "panne" ? toFormErrors(error, []).formError : null}
      />
      {lecture.etat === "introuvable" && <ArticleIntrouvable />}
      {lecture.etat === "panne" && <ArticleEnPanne onReessayer={() => void refetch()} />}
      {lecture.etat === "attente" && <EnAttente />}
      {lecture.etat === "lu" && (
        <ArticleLu
          article={lecture.article}
          // Écrit sous la clé de l'article enregistré : un enregistrement tardif ne touche pas celui qui l'a remplacé.
          // Répondu après son départ, il se rendrait au membre suivant.
          onUpdated={(modifie) => {
            if (titulaire() === membre) client.setQueryData(cleArticle(modifie.id), modifie);
          }}
        />
      )}
    </div>
  );
};

export default ArticleDetails;
