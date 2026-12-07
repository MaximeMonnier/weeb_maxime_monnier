import Button from "./Button";

type BoutonPauseProps = {
  enPause: boolean;
  onClick: () => void;
};

// WCAG 2.2.2 : tout mouvement qui dure plus de cinq secondes se met en pause.
export default function BoutonPause({ enPause, onClick }: BoutonPauseProps) {
  return (
    <Button type="button" variant="ghost" size="sm" onClick={onClick}>
      {enPause ? "Reprendre le défilement" : "Mettre en pause"}
    </Button>
  );
}
