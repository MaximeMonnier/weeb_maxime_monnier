import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import Modal from "../../ui/Modal/Modal";
import type { PoigneeFormArticle } from "./FormArticle";

type ModaleFormArticleProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  // À étaler sur le formulaire : ce que la fenêtre lui demande ou lui lit.
  children: (formulaire: { ref: RefObject<PoigneeFormArticle | null> }) => ReactNode;
};

export default function ModaleFormArticle({
  open,
  title,
  onClose,
  children,
}: ModaleFormArticleProps) {
  const formulaire = useRef<PoigneeFormArticle>(null);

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
      {children({ ref: formulaire })}
    </Modal>
  );
}
