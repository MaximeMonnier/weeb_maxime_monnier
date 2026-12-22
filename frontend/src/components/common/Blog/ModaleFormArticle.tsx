import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Modal from "../../ui/Modal/Modal";
import type { LiaisonFormArticle, PoigneeFormArticle } from "./FormArticle";

type ModaleFormArticleProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  // À étaler sur le formulaire : ce que la fenêtre lui demande ou lui lit.
  children: (formulaire: LiaisonFormArticle) => ReactNode;
};

export default function ModaleFormArticle({
  open,
  title,
  onClose,
  children,
}: ModaleFormArticleProps) {
  const formulaire = useRef<PoigneeFormArticle>(null);
  // Un compteur : deux fenêtres fermées de force peuvent avoir leur envoi en vol ensemble.
  const [envoisEnVol, setEnvoisEnVol] = useState(0);
  const surEnvoi = useCallback(
    (enCours: boolean) => setEnvoisEnVol((n) => n + (enCours ? 1 : -1)),
    [],
  );

  // Vidé à l'ouverture : Chrome laisse un second Échap fermer pendant l'envoi, et le refus arrive après.
  useEffect(() => {
    if (open) formulaire.current?.effacerLesErreurs();
  }, [open]);

  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      // Fermée en plein envoi, la fenêtre perdrait le refus.
      onCancel={(e) => {
        if (formulaire.current?.envoiEnCours()) e.preventDefault();
      }}
    >
      {children({ ref: formulaire, surEnvoi, verrouille: envoisEnVol > 0 })}
    </Modal>
  );
}
