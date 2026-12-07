import { useFocusSurMessage } from "../../../hooks/useFocusSurMessage";

type ErrorAlertProps = {
  message?: string | null;
  // Pour le refus qui emporte le formulaire avec la session.
  focus?: boolean;
};

export default function ErrorAlert({ message, focus = false }: ErrorAlertProps) {
  const cible = useFocusSurMessage(focus, message);

  // Toujours rendu : une région live apparue avec son texte n'est pas annoncée.
  return (
    <p {...cible} role="alert" className="form-alert form-alert-error">
      {message}
    </p>
  );
}
