import { Link, useLocation } from "react-router-dom";
import { useIsAuthenticated } from "../../hooks/useIsAuthenticated";
import { useListePaginee } from "../../hooks/useListePaginee";
import { LIEN_BLOG, LIEN_MES_ARTICLES } from "../../lib/navigation";
import type { ArticleListItem } from "../../types/article";
import { buttonClasses } from "../../components/ui/Button/buttonClasses";
import HeroTitle from "../../components/ui/Title/HeroTitle";
import TitreDOnglet from "../../components/ui/Title/TitreDOnglet";
import ReserveAuxMembres from "../../components/common/Compte/ReserveAuxMembres";
import ListeDArticles from "../../components/common/Blog/ListeDArticles";

// Séparée de la garde : un hook ne s'appelle pas sous condition, et un visiteur ne doit rien demander à l'API.
function ListeDeMesArticles() {
  const { key } = useLocation();
  const { elements, pageSuivante, chargement, erreur, voirPlus, recharger } =
    useListePaginee<ArticleListItem>("/articles/mine/", key);

  return (
    <>
      <ListeDArticles
        articles={elements}
        messageSiVide="Vous n'avez encore écrit aucun article."
        erreur={erreur}
        pageSuivante={pageSuivante}
        chargement={chargement}
        onVoirPlus={voirPlus}
        onReessayer={recharger}
      />
      {elements?.length === 0 && (
        <Link
          to={LIEN_BLOG.to}
          className={buttonClasses({ size: "cta", className: "mt-6" })}
        >
          Aller au blog
        </Link>
      )}
    </>
  );
}

const MesArticles = () => {
  const isAuthenticated = useIsAuthenticated();

  return (
    <div className="container-custom">
      <TitreDOnglet>{LIEN_MES_ARTICLES.label}</TitreDOnglet>
      <HeroTitle align="left" line1={<>{LIEN_MES_ARTICLES.label}</>} />
      <div className="mt-6 mb-16">
        {isAuthenticated ? (
          <ListeDeMesArticles />
        ) : (
          <ReserveAuxMembres action="pour retrouver vos articles" />
        )}
      </div>
    </div>
  );
};

export default MesArticles;
