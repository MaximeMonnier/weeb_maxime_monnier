import type { Ref } from "react";
import Button from "./Button";

type BoutonReessayerProps = {
  onClick: () => void;
  ref?: Ref<HTMLButtonElement>;
};

export default function BoutonReessayer({ onClick, ref }: BoutonReessayerProps) {
  return (
    <Button
      ref={ref}
      type="button"
      variant="outline"
      size="cta"
      onClick={onClick}
    >
      Réessayer
    </Button>
  );
}
