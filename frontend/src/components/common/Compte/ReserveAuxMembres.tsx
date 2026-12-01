import TextLink from "../Navigation/TextLink";

type ReserveAuxMembresProps = {
  // Fin de la phrase : « pour changer votre mot de passe ».
  action: string;
};

export default function ReserveAuxMembres({ action }: ReserveAuxMembresProps) {
  return (
    <p className="text-center">
      Cette page est réservée aux membres.{" "}
      <TextLink to="/login">Connectez-vous</TextLink>{" "}
      {action}.
    </p>
  );
}
