import Button from "./Button";

type BoutonPauseProps = {
  enPause: boolean;
  onClick: () => void;
  className?: string;
};

// WCAG 2.2.2 : tout mouvement qui dure plus de cinq secondes se met en pause.
export default function BoutonPause({
  enPause,
  onClick,
  className,
}: BoutonPauseProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      className={className}
    >
      {enPause ? "Reprendre le défilement" : "Mettre en pause"}
    </Button>
  );
}
