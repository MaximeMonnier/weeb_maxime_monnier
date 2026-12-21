import { buttonClasses } from "./buttonClasses";

type BoutonReessayerProps = {
  onClick: () => void;
};

export default function BoutonReessayer({ onClick }: BoutonReessayerProps) {
  return (
    <button
      type="button"
      className={buttonClasses({ variant: "outline", size: "cta" })}
      onClick={onClick}
    >
      Réessayer
    </button>
  );
}
