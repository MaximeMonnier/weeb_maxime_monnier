import type { ReactNode } from "react";
import { useFocusApresAttente } from "../../../hooks/useFocusApresAttente";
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
  const bouton = useFocusApresAttente(chargement);

  return (
    <div className="mt-8 flex justify-center">
      <Button ref={bouton} variant="outline" disabled={chargement} onClick={onClick}>
        {children}
      </Button>
    </div>
  );
}
