import { useState, type RefObject } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";

// RHF viderait le champ fichier à chaque `setValue` et cocherait la case d'office : il ne garde qu'une ancre, et le focus
// d'un refus passe par elle. Stable, sinon chaque rendu réenregistrerait et RHF réémettrait ses valeurs.
export function useAncre(
  cibleRef: RefObject<HTMLInputElement | null>,
  enregistrement: UseFormRegisterReturn,
) {
  const [ancre] = useState(() => ({
    name: enregistrement.name,
    focus: () => cibleRef.current?.focus(),
  }));
  // Rejouée à chaque rendu : c'est ce qui réenregistre l'ancre après un `reset`.
  return (element: HTMLInputElement | null) => {
    cibleRef.current = element;
    if (element) enregistrement.ref(ancre);
  };
}
