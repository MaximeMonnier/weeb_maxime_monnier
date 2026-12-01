import React, { useEffect, useId, useRef } from "react";
import { cx } from "../../../lib/cx";
import { buttonClasses } from "../Button/buttonClasses";

type ModalProps = Omit<
  React.DialogHTMLAttributes<HTMLDialogElement>,
  "open" | "title" | "onClose"
> & {
  open: boolean;
  title: string;
  // Appelé une fois la fenêtre fermée, croix ou Échap : le parent doit y repasser `open` à faux.
  onClose: () => void;
};

export default function Modal({
  open,
  title,
  onClose,
  className,
  children,
  ...props
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Échap ferme le dialog sans passer par `open`, et `showModal()` lève s'il est déjà ouvert.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  function fermer() {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Comme Échap : un refus du parent (`onCancel`) garde la fenêtre ouverte.
    if (dialog.dispatchEvent(new Event("cancel", { cancelable: true }))) {
      dialog.close();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className={cx(
        "m-auto w-full max-w-2xl rounded-lg bg-surface-alt p-6 text-ink backdrop:bg-black/50",
        className,
      )}
      {...props}
    >
      <div className="flex items-center justify-between mb-4">
        <h3 id={titleId} className="text-xl font-bold">
          {title}
        </h3>
        <button
          className={buttonClasses({
            variant: "ghost",
            size: "icon",
            rond: true,
            className: "text-2xl font-bold hover:text-error",
          })}
          onClick={fermer}
          aria-label="Fermer"
        >
          ✕
        </button>
      </div>

      {children}
    </dialog>
  );
}
