import { useEffect, useState, type BaseSyntheticEvent } from "react";
import {
  get,
  useForm,
  useWatch,
  type DefaultValues,
  type FieldError,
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
import { useFocusDuRefus } from "./useFocusDuRefus";

type OptionsEnvoi<F extends string, R> = {
  unauthorized?: string;
  notFound?: ContenuSupprime;
  translate?: (refus: FormApiErrors<F>, err: unknown) => FormApiErrors<F>;
  // Vide le formulaire et pose ce message ; une fonction le tire du résultat de `send`.
  succes?: string | ((resultat: R) => string);
  // Après la confirmation : la navigation, par exemple.
  apresSucces?: () => void;
  // Appelé à true juste avant `send`, puis à false quand il se termine, refusé ou non.
  surEnvoi?: (enCours: boolean) => void;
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
    // Le focus attend le rendu de l'erreur, que RHF ne garantit pas : voir `useFocusDuRefus`.
    shouldFocusError: false,
  });
  // Les valeurs initiales sont complètes : useWatch les type en partiel.
  const valeurs = useWatch({ control }) as T;
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const { viserLeRefus, rendre, oublier, noterLeDepart } = useFocusDuRefus({
    errors,
    isSubmitting,
    setFocus,
  });

  // `reValidateMode` laisse l'erreur en place à la frappe : c'est ici qu'elle se périme, champ par champ.
  useEffect(() => {
    return subscribe({
      formState: { values: true },
      callback: ({ name }) => {
        if (!name) return;
        clearErrors(name as Path<T>);
        clearErrors(SERVEUR);
        setConfirmation(null);
        oublier();
      },
    });
  }, [subscribe, clearErrors, oublier]);

  // Ce qu'un champ étale : son enregistrement et le message de son refus.
  const champ = <N extends Path<T>>(nom: N) => ({
    ...register(nom),
    error: (get(errors, nom) as FieldError | undefined)?.message,
  });

  function envoyer<R>(
    send: (valeurs: T) => Promise<R>,
    {
      unauthorized,
      notFound,
      translate,
      succes,
      apresSucces,
      surEnvoi,
    }: OptionsEnvoi<F, R> = {},
  ) {
    return async (e?: BaseSyntheticEvent) => {
      const avant = document.activeElement;
      noterLeDepart(avant);
      // Avant la validation : un refus ne doit pas s'afficher à côté du succès précédent.
      setConfirmation(null);
      await handleSubmit(async (valeurs) => {
        let resultat: R;
        surEnvoi?.(true);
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
          if (refuses.length > 0) viserLeRefus();
          else rendre(avant);
          return;
        } finally {
          surEnvoi?.(false);
        }
        const texte = typeof succes === "function" ? succes(resultat) : succes;
        if (texte !== undefined) {
          reset(valeursInitiales);
          setConfirmation(texte);
        }
        rendre(avant);
        apresSucces?.();
      }, viserLeRefus)(e);
    };
  }

  return {
    champ,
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
