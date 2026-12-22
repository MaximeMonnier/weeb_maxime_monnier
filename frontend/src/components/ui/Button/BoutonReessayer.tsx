import type { Ref } from "react";
import { buttonClasses } from "./buttonClasses";

type BoutonReessayerProps = {
  onClick: () => void;
  ref?: Ref<HTMLButtonElement>;
};

export default function BoutonReessayer({ onClick, ref }: BoutonReessayerProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={buttonClasses({ variant: "outline", size: "cta" })}
      onClick={onClick}
    >
      Réessayer
    </button>
  );
}
