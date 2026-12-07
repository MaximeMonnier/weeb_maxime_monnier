import { useEffect, useRef } from "react";

type SuccessAlertProps = {
  message?: React.ReactNode;
  // Pour le message qui remplace le formulaire : son bouton disparu emporte le focus.
  focus?: boolean;
};

export default function SuccessAlert({ message, focus = false }: SuccessAlertProps) {
  const paragraphe = useRef<HTMLParagraphElement>(null);
  // La présence, pas le contenu : un message en JSX change d'identité à chaque rendu.
  const present = Boolean(message);

  useEffect(() => {
    if (focus && present) paragraphe.current?.focus();
  }, [focus, present]);

  // Toujours monté : une région live apparue avec son texte n'est pas annoncée.
  return (
    <p
      ref={paragraphe}
      role="status"
      tabIndex={focus ? -1 : undefined}
      className="form-alert-success"
    >
      {message}
    </p>
  );
}
