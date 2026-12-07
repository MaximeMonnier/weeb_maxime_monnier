import type { ReactNode, RefObject } from "react";
import { useFocusApresAttente } from "../../../hooks/useFocusApresAttente";
import Button from "./Button";

type BoutonVoirPlusProps = {
  children: ReactNode;
  chargement: boolean;
  onClick: () => void;
  // Reçoit le focus quand la dernière page retire le bouton.
  finDeListe: RefObject<HTMLElement | null>;
};

export default function BoutonVoirPlus({
  children,
  chargement,
  onClick,
  finDeListe,
}: BoutonVoirPlusProps) {
  const bouton = useFocusApresAttente(chargement, finDeListe);

  return (
    <div className="mt-8 flex justify-center">
      <Button ref={bouton} variant="outline" disabled={chargement} onClick={onClick}>
        {children}
      </Button>
    </div>
  );
}
