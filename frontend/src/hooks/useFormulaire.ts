import { useEffect, useRef, useState, type BaseSyntheticEvent } from "react";
import {
  useForm,
  useWatch,
  type DefaultValues,
  type FieldValues,
  type Path,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ZodType } from "zod";
import {
  toFormErrors,
  type ContenuSupprime,
  type FormApiErrors,
} from "../lib/apiErrors";
import { rendreLeFocus } from "../lib/focus";

type OptionsEnvoi<F extends string, R> = {
  unauthorized?: string;
  notFound?: ContenuSupprime;
  translate?: (refus: FormApiErrors<F>, err: unknown) => FormApiErrors<F>;
  // Vide le formulaire et pose ce message ; une fonction le tire du résultat de `send`.
  succes?: string | ((resultat: R) => string);
  // Après la confirmation : la navigation, par exemple.
  apresSucces?: () => void;
};

type Options<T extends FieldValues, F extends Path<T>> = {
  schema: ZodType<T, T>;
  valeursInitiales: T;
  // Clés du schéma que l'API peut refuser.
  champs: readonly F[];
};

const SERVEUR = "root.serveur";

export function useFormulaire<T extends FieldValues, F extends Path<T> = Path<T>>({
  schema,
  valeursInitiales,
  champs,
}: Options<T, F>) {
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    setValue,
    setFocus,
    reset,
    control,
    subscribe,
    formState: { errors, isSubmitting },
  } = useForm<T, unknown, T>({
    resolver: zodResolver(schema),
    defaultValues: valeursInitiales as DefaultValues<T>,
    mode: "onSubmit",
    reValidateMode: "onSubmit",
    // Le focus attend le rendu de l'erreur, que RHF ne garantit pas : voir l'effet.
    shouldFocusError: false,
  });
  const valeurs = useWatch({ control });
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const focusAPoser = useRef(false);
  const focusARendre = useRef<Element | null>(null);

  // Aucune revalidation à la frappe : une erreur réécrite à chaque touche serait relue en boucle.
  useEffect(() => {
    return subscribe({
      formState: { values: true },
      callback: ({ name }) => {
        if (!name) return;
        clearErrors(name as Path<T>);
        clearErrors(SERVEUR);
        setConfirmation(null);
        focusAPoser.current = false;
      },
    });
  }, [subscribe, clearErrors]);

  // Après chaque rendu, pas avant : l'erreur doit déjà être publiée, sinon rien n'en est annoncé.
  // Le fieldset de `SaisieVerrouillee` désactive les champs tant que l'envoi dure : ils refusent le focus.
  useEffect(() => {
    if (isSubmitting) return;
    if (focusAPoser.current) {
      const premier = Object.keys(valeursInitiales).find(
        (nom) => errors[nom as keyof typeof errors],
      );
      if (premier) {
        setFocus(premier as Path<T>);
        focusAPoser.current = false;
      }
    }
    if (focusARendre.current) {
      rendreLeFocus(focusARendre.current);
      focusARendre.current = null;
    }
  });

  function envoyer<R>(
    send: (valeurs: T) => Promise<R>,
    {
      unauthorized,
      notFound,
      translate,
      succes,
      apresSucces,
    }: OptionsEnvoi<F, R> = {},
  ) {
    return async (e?: BaseSyntheticEvent) => {
      const focusAvant = document.activeElement;
      // Avant la validation : un refus ne doit pas s'afficher à côté du succès précédent.
      setConfirmation(null);
      await handleSubmit(async (valeurs) => {
        let resultat: R;
        try {
          resultat = await send(valeurs);
        } catch (err) {
          const refus = toFormErrors(err, champs, { unauthorized, notFound });
          const { fieldErrors, formError } = translate ? translate(refus, err) : refus;
          const refuses = Object.entries(fieldErrors).filter(([, message]) => message);
          for (const [champ, message] of refuses) {
            setError(champ as Path<T>, { type: "serveur", message: message as string });
          }
          if (formError) setError(SERVEUR, { type: "serveur", message: formError });
          if (refuses.length > 0) focusAPoser.current = true;
          else focusARendre.current = focusAvant;
          return;
        }
        const texte = typeof succes === "function" ? succes(resultat) : succes;
        if (texte !== undefined) {
          reset(valeursInitiales);
          setConfirmation(texte);
        }
        focusARendre.current = focusAvant;
        apresSucces?.();
      }, () => {
        focusAPoser.current = true;
      })(e);
    };
  }

  return {
    register,
    errors,
    formError: errors.root?.serveur?.message ?? null,
    confirmation,
    isSubmitting,
    valeurs,
    setValue,
    clearErrors,
    reset,
    envoyer,
  };
}
