import { act, renderHook } from "@testing-library/react";
import { z } from "zod";

import { useFormulaire } from "../hooks/useFormulaire";

const schema = z.object({
  email: z.string().min(1, "L'email est requis"),
  sujet: z.string().min(1, "Le sujet est requis"),
  message: z.string().min(1, "Le message est requis"),
  themes: z.array(z.string()),
});

export const CHAMPS_INITIAUX = { email: "", sujet: "", message: "", themes: [] as string[] };
const NOMS = ["email", "sujet", "message"] as const;
const REFUSABLES = [...NOMS, "themes"] as const;

// Un `fieldset` comme `SaisieVerrouillee`, désactivé tant que l'envoi dure.
export function monterLeFormulaire(options: {
  champs?: readonly (typeof REFUSABLES)[number][];
  // Ordre des champs dans le DOM, quand il diffère de celui des valeurs initiales.
  ordreDom?: readonly (typeof NOMS)[number][];
  // Champs affichés sans `register` : un refus qui les vise n'a aucune ref à focaliser.
  sansRef?: readonly (typeof NOMS)[number][];
} = {}) {
  const fieldset = document.createElement("fieldset");
  // Un groupe de cases en tête : RHF range `{ type, name }` dans `ref`, les éléments dans `refs`.
  const cases = ["art", "musique"].map((valeur) => {
    const caseACocher = document.createElement("input");
    caseACocher.type = "checkbox";
    caseACocher.name = "themes";
    caseACocher.value = valeur;
    fieldset.append(caseACocher);
    return caseACocher;
  });
  const saisies = {} as Record<(typeof NOMS)[number], HTMLInputElement>;
  for (const nom of options.ordreDom ?? NOMS) {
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
      champs: options.champs ?? REFUSABLES,
    });
    fieldset.disabled = formulaire.isSubmitting;
    for (const caseACocher of cases) formulaire.register("themes").ref(caseACocher);
    // Ce que fait l'étalement de `register` sur un `Input`, à chaque rendu : `reset` vide les
    // champs enregistrés, seule la `ref` rejouée au rendu suivant les relie de nouveau.
    for (const nom of NOMS) {
      if (!options.sansRef?.includes(nom)) formulaire.register(nom).ref(saisies[nom]);
    }
    return formulaire;
  });

  return { ...rendu, saisies, cases };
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
