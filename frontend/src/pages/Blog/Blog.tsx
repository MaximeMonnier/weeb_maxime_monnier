import { useState, useSyncExternalStore } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useIsAuthenticated } from "../../hooks/useIsAuthenticated";
import { dernierMembre, subscribeToTokens } from "../../lib/tokens";
import { useCategories } from "../../components/common/Blog/useCategories";
import { useListePaginee } from "../../hooks/useListePaginee";
import {
  CHEMINS,
  ETAT_FILTRE,
  LIEN_CONNEXION,
  LIEN_MES_ARTICLES,
  etatDOrigine,
} from "../../lib/navigation";
import { adresseAvecFiltres, normaliserRecherche } from "../../lib/recherche";
import type { Article, ArticleListItem } from "../../types/article";
import Button from "../../components/ui/Button/Button";
import { buttonClasses } from "../../components/ui/Button/buttonClasses";
import HeroTitle from "../../components/ui/Title/HeroTitle";
import TitreDOnglet from "../../components/ui/Title/TitreDOnglet";
import Alert from "../../components/ui/Alert/Alert";
import FormArticle from "../../components/common/Blog/FormArticle";
import ModaleFormArticle from "../../components/common/Blog/ModaleFormArticle";
import ListeDArticles from "../../components/common/Blog/ListeDArticles";
import PucesCategories from "../../components/common/Blog/PucesCategories";
import RechercheArticles from "../../components/common/Blog/RechercheArticles";

const Blog = () => {
  const [params, setParams] = useSearchParams();
  const { pathname, search, key } = useLocation();
  // L'adresse est la seule source de la recherche et de la catégorie : le retour arrière les restitue.
  const q = normaliserRecherche(params.get("q") ?? "");
  const category = normaliserRecherche(params.get("category") ?? "");
  const categories = useCategories();
  // Un slug inconnu (catégorie renommée, vieux lien) se nomme tel quel.
  const nomDeLaCategorie =
    categories?.find(({ slug }) => slug === category)?.name ?? category;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [articleEcrit, setArticleEcrit] = useState<Article | null>(null);
  const isAuthenticated = useIsAuthenticated();
  // Clé du formulaire de création : le texte d'un membre ne passe pas au suivant.
  const membre = useSyncExternalStore(subscribeToTokens, dernierMembre);

  const {
    elements: articles,
    pageSuivante,
    chargement: isLoading,
    erreur,
    voirPlus,
    recharger,
  } = useListePaginee<ArticleListItem>(
    adresseAvecFiltres("/articles/", { q, category }),
    key,
  );

  const rechercher = (saisie: string) => {
    const terme = normaliserRecherche(saisie);
    // Relancer la même recherche empilerait une entrée identique dans l'historique.
    if (terme === q) return;
    setParams(
      (avant) => {
        const suivants = new URLSearchParams(avant);
        if (terme) suivants.set("q", terme);
        else suivants.delete("q");
        return suivants;
      },
      { state: ETAT_FILTRE },
    );
  };

  return (
    <div className="container-custom">
      <TitreDOnglet>Blog</TitreDOnglet>
      <HeroTitle
        align="left"
        line1={<>Nos articles vont vous plaire !</>}
      />
      <div className="w-full flex justify-between items-center mt-6">
        <p className="py-6 text-ink-soft">
          Des articles récents pour vous{" "}
          <span className="text-accent font-bold">inspirer !</span>
        </p>
        {isAuthenticated ? (
          <Button
            variant="primary"
            className="ml-4"
            onClick={() => {
              setArticleEcrit(null);
              setIsModalOpen(true);
            }}
          >
            Créer un article
          </Button>
        ) : (
          <Link
            to={LIEN_CONNEXION.to}
            state={etatDOrigine(pathname + search)}
            className={buttonClasses({
              size: "cta",
              className: "ml-4",
            })}
          >
            Se connecter pour publier
          </Link>
        )}
      </div>
      <Alert
        ton="succes"
        message={
          articleEcrit &&
          (articleEcrit.status === "draft" ? (
            <>
              Brouillon enregistré, visible de vous seul dans{" "}
              <Link to={LIEN_MES_ARTICLES.to} className="underline">
                {LIEN_MES_ARTICLES.label}
              </Link>
              .
            </>
          ) : (
            <>
              Article publié :{" "}
              <Link to={CHEMINS.article(articleEcrit.id)} className="underline">
                {articleEcrit.title}
              </Link>
            </>
          ))
        }
      />
      <RechercheArticles valeur={q} onRechercher={rechercher} />
      {categories && categories.length > 0 && (
        <nav aria-label="Catégories" className="mt-4">
          <PucesCategories
            categories={categories}
            active={category}
            barre={{ recherche: q }}
          />
        </nav>
      )}
      <div className="mt-6 mb-16">
        <ListeDArticles
          articles={articles}
          messageSiVide={
            q
              ? `Aucun article ne correspond à « ${q} ».`
              : category
                ? `Aucun article dans la catégorie « ${nomDeLaCategorie} ».`
                : "Aucun article n'a encore été publié."
          }
          erreur={erreur}
          pageSuivante={pageSuivante}
          chargement={isLoading}
          onVoirPlus={voirPlus}
          onReessayer={recharger}
        />
      </div>

      <ModaleFormArticle
        open={isModalOpen}
        title="Nouvel article"
        onClose={() => setIsModalOpen(false)}
      >
        {(formulaire) => (
          <FormArticle
            key={membre}
            {...formulaire}
            categories={categories ?? []}
            onCreated={(article) => {
              setIsModalOpen(false);
              setArticleEcrit(article);
              // La liste publique ne rend pas les brouillons : la recharger ne le montrerait pas.
              if (article.status !== "draft") recharger();
            }}
          />
        )}
      </ModaleFormArticle>
    </div>
  );
};

export default Blog;
