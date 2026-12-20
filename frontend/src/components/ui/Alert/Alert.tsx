import { useFocusSurMessage } from "../../../hooks/useFocusSurMessage";

const TONS = {
  erreur: { role: "alert", classe: "form-alert form-alert-error" },
  succes: { role: "status", classe: "form-alert form-alert-success" },
} as const;

type AlertProps = {
  ton: keyof typeof TONS;
  message?: React.ReactNode;
  // Pour le message qui remplace le formulaire, ou le refus qui l'emporte avec la session.
  focus?: boolean;
};

export default function Alert({ ton, message, focus = false }: AlertProps) {
  const cible = useFocusSurMessage(focus, message);
  const { role, classe } = TONS[ton];

  // Toujours rendu : une région live apparue avec son texte n'est pas annoncée.
  return (
    <p {...cible} role={role} className={classe}>
      {message}
    </p>
  );
}
