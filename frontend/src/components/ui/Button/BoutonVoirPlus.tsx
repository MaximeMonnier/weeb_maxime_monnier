import type { ReactNode } from "react";
import Button from "./Button";

type BoutonVoirPlusProps = {
  children: ReactNode;
  chargement: boolean;
  onClick: () => void;
};

export default function BoutonVoirPlus({
  children,
  chargement,
  onClick,
}: BoutonVoirPlusProps) {
  return (
    <div className="mt-8 flex justify-center">
      <Button variant="outline" disabled={chargement} onClick={onClick}>
        {children}
      </Button>
    </div>
  );
}
