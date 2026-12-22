import { Link, useLocation } from "react-router-dom";
import { useIsAuthenticated } from "../../../hooks/useIsAuthenticated";
import { LIEN_CONNEXION, etatDOrigine } from "../../../lib/navigation";
import Button from "../../ui/Button/Button";
import { buttonClasses } from "../../ui/Button/buttonClasses";

type EnTeteDuBlogProps = {
  onEcrire: () => void;
};

export default function EnTeteDuBlog({ onEcrire }: EnTeteDuBlogProps) {
  const { pathname, search } = useLocation();
  const isAuthenticated = useIsAuthenticated();

  return (
    <div className="w-full flex justify-between items-center mt-6">
      <p className="py-6 text-ink-soft">
        Des articles récents pour vous{" "}
        <span className="text-accent font-bold">inspirer !</span>
      </p>
      {isAuthenticated ? (
        <Button variant="primary" className="ml-4" onClick={onEcrire}>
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
  );
}
