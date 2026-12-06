import { useState, type ChangeEvent, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { toFormErrors, type FormApiErrors } from "../lib/apiErrors";

// `E` : champs hors de l'état du formulaire, un fichier par exemple.
export type FormErrors<T, E extends string = never> = Partial<
  Record<keyof T | E, string>
>;

type SubmitOptions<T, E extends string, F extends (keyof T | E) & string> = {
  rules?: (values: T) => FormErrors<T, E>;
  fields: readonly F[];
  send: (values: T) => Promise<void>;
  unauthorized?: string;
  translate?: (refus: FormApiErrors<F>, err: unknown) => FormApiErrors<F>;
};

const SANS_REGLE = () => ({});

// Sans focus déplacé, un lecteur d'écran n'entend rien du refus.
function focaliserLePremierRefus(formulaire: EventTarget | null, refus: object) {
  if (!(formulaire instanceof HTMLFormElement)) return false;
  const champ = Array.from(formulaire.elements).find(
    (element): element is HTMLInputElement | HTMLTextAreaElement =>
      (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) &&
      element.name in refus,
  );
  champ?.focus();
  return champ !== undefined;
}

// Le navigateur retire le focus d'un champ désactivé pendant l'envoi ; qui l'a placé ailleurs depuis le garde.
function rendreLeFocus(avant: Element | null) {
  if (avant instanceof HTMLElement && avant.isConnected && document.activeElement === document.body) {
    avant.focus();
  }
}

export function useForm<
  T extends Record<string, string>,
  E extends string = never,
>(initialValues: T) {
  const [formData, setFormData] = useState<T>(initialValues);
  const [errors, setErrors] = useState<FormErrors<T, E>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleChange(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    markChanged(name as keyof T);
    setConfirmation(null);
  }

  // Seul appel à faire pour un champ `E`, hors de `formData`.
  function markChanged(name: keyof T | E) {
    setFormError(null);
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  }

  function clearErrors() {
    setErrors({});
    setFormError(null);
  }

  async function submit<F extends (keyof T | E) & string>(
    e: FormEvent,
    { rules = SANS_REGLE, fields, send, unauthorized, translate }: SubmitOptions<T, E, F>,
  ) {
    e.preventDefault();
    // Avant les règles : un refus ne doit pas s'afficher à côté du succès précédent.
    setConfirmation(null);
    // React remet `currentTarget` à null dès que le gestionnaire rend la main : à lire avant `send`.
    const formulaire = e.currentTarget;
    const focusAvant = document.activeElement;
    const found = rules(formData);
    if (Object.keys(found).length > 0) {
      // Le champ doit porter son erreur avant le focus, sinon rien n'en est annoncé.
      flushSync(() => setErrors(found));
      focaliserLePremierRefus(formulaire, found);
      return;
    }
    setErrors(found);

    setFormError(null);
    setIsSubmitting(true);
    try {
      await send(formData);
      flushSync(() => setIsSubmitting(false));
      rendreLeFocus(focusAvant);
    } catch (err) {
      const refus = toFormErrors(err, fields, { unauthorized });
      const { fieldErrors, formError } = translate ? translate(refus, err) : refus;
      // Un champ désactivé ne prend pas le focus : l'envoi se relâche avec les erreurs.
      flushSync(() => {
        // F n'a que des clés de T et E, mais TypeScript ne le déduit pas d'un générique.
        setErrors(fieldErrors as FormErrors<T, E>);
        setIsSubmitting(false);
      });
      setFormError(formError);
      if (!focaliserLePremierRefus(formulaire, fieldErrors)) rendreLeFocus(focusAvant);
    }
  }

  return {
    formData,
    setFormData,
    errors,
    formError,
    confirmation,
    setConfirmation,
    isSubmitting,
    handleChange,
    markChanged,
    clearErrors,
    submit,
  };
}
