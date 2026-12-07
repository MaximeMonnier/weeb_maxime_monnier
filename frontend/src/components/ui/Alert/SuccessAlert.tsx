import { useFocusSurMessage } from "../../../hooks/useFocusSurMessage";

type SuccessAlertProps = {
  message?: React.ReactNode;
  // Pour le message qui remplace le formulaire.
  focus?: boolean;
};

export default function SuccessAlert({ message, focus = false }: SuccessAlertProps) {
  const cible = useFocusSurMessage(focus, message);

  // Toujours monté : une région live apparue avec son texte n'est pas annoncée.
  return (
    <p {...cible} role="status" className="form-alert form-alert-success">
      {message}
    </p>
  );
}
