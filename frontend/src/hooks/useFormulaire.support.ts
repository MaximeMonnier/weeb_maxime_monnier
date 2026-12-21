import { act, renderHook } from "@testing-library/react";
import { z } from "zod";

import { useFormulaire } from "./useFormulaire";

const schema = z.object({
  email: z.string().min(1, "L'email est requis"),
  sujet: z.string().min(1, "Le sujet est requis"),
  message: z.string().min(1, "Le message est requis"),
});

export const CHAMPS_INITIAUX = { email: "", sujet: "", message: "" };
export const NOMS = ["email", "sujet", "message"] as const;

// Un `fieldset` comme `SaisieVerrouillee`, désactivé tant que l'envoi dure.
export function monterLeFormulaire(options: { champs?: readonly (typeof NOMS)[number][] } = {}) {
  const fieldset = document.createElement("fieldset");
  const saisies = {} as Record<(typeof NOMS)[number], HTMLInputElement>;
  for (const nom of NOMS) {
    const saisie = document.createElement("input");
    saisie.name = nom;
    fieldset.append(saisie);
    saisies[nom] = saisie;
  }
  document.body.append(fieldset);

  const rendu = renderHook(() => {
    const formulaire = useFormulaire({
      schema,
      valeursInitiales: CHAMPS_INITIAUX,
      champs: options.champs ?? NOMS,
    });
    fieldset.disabled = formulaire.isSubmitting;
    return formulaire;
  });
  // Ce que fait l'étalement de `register` sur un `Input` : la `ref` relie le champ au hook.
  for (const nom of NOMS) rendu.result.current.register(nom).ref(saisies[nom]);

  return { ...rendu, saisies, fieldset };
}

type Rendu = ReturnType<typeof monterLeFormulaire>;

// Une frappe vue par React Hook Form : la valeur posée, puis le `onChange` de `register`.
export function saisir(rendu: Rendu, nom: (typeof NOMS)[number], valeur: string) {
  rendu.saisies[nom].value = valeur;
  act(() => {
    void rendu.result.current.register(nom).onChange({
      target: rendu.saisies[nom],
      type: "change",
    });
  });
}

export const refusApi = (data: object) => Promise.reject({ status: 400, data });
