import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useIsAuthenticated } from "../../hooks/useIsAuthenticated";
import { useListePaginee } from "../../hooks/useListePaginee";
import { LIEN_BLOG, LIEN_CONNEXION, etatDOrigine } from "../../lib/navigation";
import type { ArticleListItem } from "../../types/article";
import ErrorAlert from "../../components/ui/Alert/ErrorAlert";
import Button from "../../components/ui/Button/Button";
import { buttonClasses } from "../../components/ui/Button/buttonClasses";
import HeroTitle from "../../components/ui/Title/HeroTitle";
import TitreDOnglet from "../../components/ui/Title/TitreDOnglet";
import Modal from "../../components/ui/Modal/Modal";
import ArticleCard from "../../components/common/Blog/ArticleCard";
import FormArticle, {
  type PoigneeFormArticle,
} from "../../components/common/Blog/FormArticle";

const Blog = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const formulaire = useRef<PoigneeFormArticle>(null);
  const isAuthenticated = useIsAuthenticated();

  const {
    elements: articles,
    pageSuivante,
    chargement: isLoading,
    erreur,
    voirPlus,
    recharger,
  } = useListePaginee<ArticleListItem>("/articles/");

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
            // Vidé aussi à l'ouverture : Chrome laisse un second Échap fermer pendant l'envoi.
            onClick={() => {
              formulaire.current?.effacerLesErreurs();
              setIsModalOpen(true);
            }}
          >
            Créer un article
          </Button>
        ) : (
          <Link
            to={LIEN_CONNEXION.to}
            state={etatDOrigine(LIEN_BLOG.to)}
            className={buttonClasses({
              size: "cta",
              className: "ml-4",
            })}
          >
            Se connecter pour publier
          </Link>
        )}
      </div>
      <div className="mt-6 mb-16">
        {articles?.length === 0 && (
          <p className="text-ink-soft">Aucun article n'a encore été publié.</p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {articles?.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
        <div className="mt-6">
          <ErrorAlert message={erreur} />
        </div>
        {pageSuivante !== null && (
          <div className="mt-8 flex justify-center">
            <Button
              variant="outline"
              disabled={isLoading}
              onClick={voirPlus}
            >
              Voir plus d'articles
            </Button>
          </div>
        )}
      </div>

      <Modal
        open={isModalOpen}
        title="Nouvel article"
        onClose={() => {
          setIsModalOpen(false);
          formulaire.current?.effacerLesErreurs();
        }}
        // Fermée en plein envoi, la fenêtre recevrait le refus à retardement, à sa réouverture.
        onCancel={(e) => {
          if (formulaire.current?.envoiEnCours()) e.preventDefault();
        }}
      >
        <FormArticle
          ref={formulaire}
          onCreated={() => {
            setIsModalOpen(false);
            recharger();
          }}
        />
      </Modal>
    </div>
  );
};

export default Blog;
