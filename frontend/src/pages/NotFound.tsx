import { Link } from "react-router-dom";
import { Home, Search } from "lucide-react";
import { buttonClasses } from "../components/ui/Button/buttonClasses";
import Encadre from "../components/ui/Cadre/Encadre";
import PageDeMessage from "../components/ui/PageDeMessage/PageDeMessage";
import TitreDOnglet from "../components/ui/Title/TitreDOnglet";
import { CHEMINS, LIEN_CONTACT } from "../lib/navigation";

const NotFound = () => {
  return (
    <>
      <TitreDOnglet>Page introuvable</TitreDOnglet>
      <PageDeMessage
        code="404"
        titre="Page introuvable"
        message="Désolé, la page que vous recherchez n'existe pas ou a été déplacée."
        actions={
          <>
            <Link
              to={CHEMINS.accueil}
              className={buttonClasses({ size: "cta" })}
            >
              <Home className="h-5 w-5" />
              Retour à l'accueil
            </Link>
            <Link
              to={LIEN_CONTACT.to}
              className={buttonClasses({ variant: "secondary", size: "cta" })}
            >
              <Search className="h-5 w-5" />
              Nous contacter
            </Link>
          </>
        }
        aide={
          <Encadre className="mt-12">
            <h3 className="text-lg font-semibold text-ink mb-2">
              Besoin d'aide ?
            </h3>
            <p className="text-ink-soft text-sm">
              Si vous pensez qu'il s'agit d'une erreur, n'hésitez pas à nous
              contacter pour nous signaler le problème.
            </p>
          </Encadre>
        }
      />
    </>
  );
};

export default NotFound;
