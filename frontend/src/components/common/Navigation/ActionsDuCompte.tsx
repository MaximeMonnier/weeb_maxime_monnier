import { Link } from "react-router-dom";
import Button from "../../ui/Button/Button";
import { buttonClasses } from "../../ui/Button/buttonClasses";
import {
  LIEN_CONNEXION,
  LIEN_INSCRIPTION,
  LIEN_MES_ARTICLES,
} from "../../../lib/navigation";
import LienDeMenu from "./LienDeMenu";

type ActionsDuCompteProps = {
  isAuthenticated: boolean;
  mobile?: boolean;
  onClose?: () => void;
  onLogout: () => void;
};

// Un seul rendu pour le bloc desktop et le menu mobile : seules les classes de mise en page changent.
export default function ActionsDuCompte({
  isAuthenticated,
  mobile = false,
  onClose,
  onLogout,
}: ActionsDuCompteProps) {
  if (isAuthenticated) {
    return (
      <>
        <LienDeMenu item={LIEN_MES_ARTICLES} mobile={mobile} onClick={onClose} />

        <Button
          type="button"
          variant="outline"
          size={mobile ? "md" : "sm"}
          fullWidth={mobile}
          className={mobile ? "mt-4" : "ml-2"}
          onClick={onLogout}
        >
          Se déconnecter
        </Button>
      </>
    );
  }

  return (
    <>
      <LienDeMenu item={LIEN_CONNEXION} mobile={mobile} onClick={onClose} />

      <Link
        to={LIEN_INSCRIPTION.to}
        onClick={onClose}
        className={buttonClasses({
          size: "cta",
          fullWidth: mobile,
          className: mobile ? "mt-4" : undefined,
        })}
      >
        {LIEN_INSCRIPTION.label}
      </Link>
    </>
  );
}
