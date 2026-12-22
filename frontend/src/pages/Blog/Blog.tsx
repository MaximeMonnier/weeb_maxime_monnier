import { useState, useSyncExternalStore } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { dernierMembre, subscribeToTokens } from "../../lib/tokens";
import { useCategories } from "../../components/common/Blog/useCategories";
import { useListePaginee } from "../../hooks/useListePaginee";
import { ETAT_FILTRE } from "../../lib/navigation";
import { adresseAvecFiltres, normaliserRecherche } from "../../lib/recherche";
import type { Article, ArticleListItem } from "../../types/article";
import HeroTitle from "../../components/ui/Title/HeroTitle";
import TitreDOnglet from "../../components/ui/Title/TitreDOnglet";
import AnnonceDeLArticle from "../../components/common/Blog/AnnonceDeLArticle";
import EnTeteDuBlog from "../../components/common/Blog/EnTeteDuBlog";
import FormArticle from "../../components/common/Blog/FormArticle";
import ModaleFormArticle from "../../components/common/Blog/ModaleFormArticle";
import ListeDArticles from "../../components/common/Blog/ListeDArticles";
import PucesCategories from "../../components/common/Blog/PucesCategories";
import RechercheArticles from "../../components/common/Blog/RechercheArticles";

const Blog = () => {
  const [params, setParams] = useSearchParams();
  const { key } = useLocation();
  // L'adresse est la seule source de la recherche et de la catégorie : le retour arrière les restitue.
  const q = normaliserRecherche(params.get("q") ?? "");
  const category = normaliserRecherche(params.get("category") ?? "");
  const categories = useCategories();
  // Un slug inconnu (catégorie renommée, vieux lien) se nomme tel quel.
  const nomDeLaCategorie =
    categories?.find(({ slug }) => slug === category)?.name ?? category;
  const [isModalOpen, setIsModalOpen] = useState(false);
  // `membre` : celui qui l'a écrit, seul à qui l'annoncer.
  const [ecrit, setEcrit] = useState<{ article: Article; membre: string | null } | null>(null);
  // Clé du formulaire de création : le texte d'un membre ne passe pas au suivant.
  const membre = useSyncExternalStore(subscribeToTokens, dernierMembre);

  const {
    elements: articles,
    resteUnePage,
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
      <EnTeteDuBlog
        onEcrire={() => {
          setEcrit(null);
          setIsModalOpen(true);
        }}
      />
      <AnnonceDeLArticle article={ecrit?.membre === membre ? ecrit.article : null} />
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
          resteUnePage={resteUnePage}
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
              // Un autre membre s'est connecté pendant l'envoi : sa fenêtre reste ouverte.
              if (dernierMembre() !== membre) return;
              setIsModalOpen(false);
              setEcrit({ article, membre });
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
