import { useLocation } from "react-router-dom";
import { LIEN_CONNEXION, etatDOrigine } from "../../../lib/navigation";
import TextLink from "../Navigation/TextLink";

type ReserveAuxMembresProps = {
  // Fin de la phrase : « pour changer votre mot de passe ».
  action: string;
};

export default function ReserveAuxMembres({ action }: ReserveAuxMembresProps) {
  const { pathname, search } = useLocation();

  return (
    <p className="text-center">
      Cette page est réservée aux membres.{" "}
      <TextLink to={LIEN_CONNEXION.to} state={etatDOrigine(pathname + search)}>
        Connectez-vous
      </TextLink>{" "}
      {action}.
    </p>
  );
}
