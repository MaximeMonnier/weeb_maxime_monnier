import { Link } from "react-router-dom";

type ReserveAuxMembresProps = {
  // Fin de la phrase : « pour changer votre mot de passe ».
  action: string;
};

export default function ReserveAuxMembres({ action }: ReserveAuxMembresProps) {
  return (
    <p className="text-center">
      Cette page est réservée aux membres.{" "}
      <Link
        to="/login"
        className="text-accent hover:underline focus-ring-primary rounded"
      >
        Connectez-vous
      </Link>{" "}
      {action}.
    </p>
  );
}
