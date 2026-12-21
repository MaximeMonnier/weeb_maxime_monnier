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

type Champ = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const estUnChamp = (n: unknown): n is Champ =>
  n instanceof HTMLInputElement ||
  n instanceof HTMLTextAreaElement ||
  n instanceof HTMLSelectElement;

// L'ordre des erreurs suit le schéma ou l'API, pas la page : le focus va au champ que l'on lit en premier.
function premierDansLeDom(refs: unknown[]) {
  const champs = refs.flatMap((ref) => {
    if (estUnChamp(ref)) return [ref];
    // Cases et radios : RHF ne garde dans `ref` que `{ type, name }`, les éléments sont dans le document.
    const nom = (ref as { name?: unknown } | undefined)?.name;
    return typeof nom === "string" ? Array.from(document.getElementsByName(nom)).filter(estUnChamp) : [];
  });
  return champs.sort((a, b) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
  )[0];
}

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
  // Les valeurs initiales sont complètes : useWatch les type en partiel.
  const valeurs = useWatch({ control }) as T;
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const focusAPoser = useRef(false);
  const focusARendre = useRef<Element | null>(null);
  const focusAvant = useRef<Element | null>(null);

  // `reValidateMode` laisse l'erreur en place à la frappe : c'est ici qu'elle se périme, champ par champ.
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
      const refuses = Object.entries(errors).filter(([nom]) => nom !== "root");
      if (refuses.length > 0) {
        focusAPoser.current = false;
        const refs = refuses.map(([, erreur]) => (erreur as { ref?: unknown } | undefined)?.ref);
        const premier = premierDansLeDom(refs);
        if (premier) setFocus(premier.name as Path<T>);
        else focusARendre.current = focusAvant.current;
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
      surEnvoi,
    }: OptionsEnvoi<F, R> = {},
  ) {
    return async (e?: BaseSyntheticEvent) => {
      const avant = document.activeElement;
      focusAvant.current = avant;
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
          if (refuses.length > 0) focusAPoser.current = true;
          else focusARendre.current = avant;
          return;
        } finally {
          surEnvoi?.(false);
        }
        const texte = typeof succes === "function" ? succes(resultat) : succes;
        if (texte !== undefined) {
          reset(valeursInitiales);
          setConfirmation(texte);
        }
        focusARendre.current = avant;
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
