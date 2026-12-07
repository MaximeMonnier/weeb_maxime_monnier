import { Link } from "react-router-dom";
import Button from "../components/ui/Button/Button";
import { buttonClasses } from "../components/ui/Button/buttonClasses";
import PageDeMessage from "../components/ui/PageDeMessage/PageDeMessage";
import TitreDOnglet from "../components/ui/Title/TitreDOnglet";
import { CHEMINS } from "../lib/navigation";

// Le repli n'appelle pas resetErrorBoundary : toute navigation, même vers la même adresse, remet la zone à zéro.
// Sauf une page dont le téléchargement a échoué : `lazy` garde l'échec, seul le rechargement la redemande.
export default function PageEnErreur() {
  return (
    <>
      <TitreDOnglet>Une erreur est survenue</TitreDOnglet>
      <PageDeMessage
        titre="Une erreur est survenue"
        message="La page n'a pas pu s'afficher. Rechargez-la, ou revenez à l'accueil."
        actions={
          <>
            <Button size="cta" onClick={() => window.location.reload()}>
              Recharger la page
            </Button>
            <Link
              to={CHEMINS.accueil}
              className={buttonClasses({ variant: "secondary", size: "cta" })}
            >
              Retour à l'accueil
            </Link>
          </>
        }
      />
    </>
  );
}
