import { useFocusApresAttente } from "../../../hooks/useFocusApresAttente";
import Alert from "../Alert/Alert";
import Button from "../Button/Button";
import Modal from "./Modal";

type ModalDeConfirmationProps = {
  open: boolean;
  title: string;
  // Libellé du bouton qui confirme.
  action: string;
  erreur: string | null;
  enCours: boolean;
  onConfirmer: () => void;
  onClose: () => void;
  // Le texte qui dit ce que la confirmation entraîne.
  children: React.ReactNode;
};

export default function ModalDeConfirmation({
  open,
  title,
  action,
  erreur,
  enCours,
  onConfirmer,
  onClose,
  children,
}: ModalDeConfirmationProps) {
  const confirmer = useFocusApresAttente(enCours);

  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      // La requête partie ne se rappelle pas : Échap reste muet jusqu'à la réponse.
      onCancel={(e) => {
        if (enCours) e.preventDefault();
      }}
    >
      <Alert ton="erreur" message={erreur} />
      <p className="mb-6">{children}</p>
      <div className="flex justify-end gap-4">
        {/* Ferme le dialogue sans prévenir : son événement `close` appelle `onClose`, une seule fois. */}
        <Button
          variant="outline"
          disabled={enCours}
          onClick={(e) => e.currentTarget.closest("dialog")?.close()}
        >
          Annuler
        </Button>
        <Button ref={confirmer} disabled={enCours} onClick={onConfirmer}>
          {action}
        </Button>
      </div>
    </Modal>
  );
}
