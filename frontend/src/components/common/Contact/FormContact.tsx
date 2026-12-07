import { ChampEmail, ChampsPrenomNom, Input, Textarea } from "../../ui/Input";
import BoutonEnvoi from "../../ui/Button/BoutonEnvoi";
import SaisieVerrouillee from "../../ui/Button/SaisieVerrouillee";
import TextLink from "../Navigation/TextLink";
import { apiFetch } from "../../../lib/api";
import { CHEMINS } from "../../../lib/navigation";
import {
  MESSAGE_LONGUEUR_MAX,
  NOM_REQUIS,
  PRENOM_REQUIS,
  erreursDe,
  regleEmail,
  regleRequise,
  regleTexte,
} from "../../../lib/validationRules";
import { useForm } from "../../../hooks/useForm";
import type { FormErrors } from "../../../hooks/useForm";
import ErrorAlert from "../../ui/Alert/ErrorAlert";
import SuccessAlert from "../../ui/Alert/SuccessAlert";

type FormData = {
  first_name: string;
  last_name: string;
  email: string;
  subject: string;
  message: string;
};

const CHAMPS = [
  "first_name",
  "last_name",
  "email",
  "subject",
  "message",
] as const;

const VALEURS_INITIALES: FormData = {
  first_name: "",
  last_name: "",
  email: "",
  subject: "",
  message: "",
};

const reglesDeSaisie = (formData: FormData): FormErrors<FormData> =>
  erreursDe({
    first_name: regleRequise(formData.first_name, PRENOM_REQUIS),
    last_name: regleRequise(formData.last_name, NOM_REQUIS),
    email: regleEmail(formData.email),
    subject: regleRequise(formData.subject, "Le sujet est requis"),
    message: regleTexte(formData.message, "Le message", MESSAGE_LONGUEUR_MAX),
  });

const FormContact = () => {
  const {
    formData,
    setFormData,
    errors,
    formError,
    confirmation,
    setConfirmation,
    isSubmitting,
    handleChange,
    submit,
  } = useForm<FormData>(VALEURS_INITIALES);

  const handleSubmit = (e: React.FormEvent) =>
    submit(e, {
      rules: reglesDeSaisie,
      fields: CHAMPS,
      send: async (values) => {
        await apiFetch("/contact/", {
          method: "POST",
          body: JSON.stringify({
            first_name: values.first_name,
            last_name: values.last_name,
            email: values.email,
            subject: values.subject,
            message: values.message,
          }),
        });
        setFormData(VALEURS_INITIALES);
        setConfirmation("Votre message est parti. Nous vous répondrons par email.");
      },
    });

  // noValidate : la bulle du navigateur sur type="email" passerait avant la règle, son message et le focus.
  return (
    <form onSubmit={handleSubmit} noValidate>
      <ErrorAlert message={formError} />
      <SuccessAlert message={confirmation} />

      <SaisieVerrouillee enCours={isSubmitting}>
        <ChampsPrenomNom
          firstName={formData.first_name}
          lastName={formData.last_name}
          firstNameError={errors.first_name}
          lastNameError={errors.last_name}
          onChange={handleChange}
        />

        <ChampEmail
          value={formData.email}
          onChange={handleChange}
          error={errors.email}
          helperText="Nous ne partagerons jamais votre email"
        />

        <Input
          label="Sujet"
          name="subject"
          type="text"
          placeholder="Objet de votre message"
          value={formData.subject}
          onChange={handleChange}
          error={errors.subject}
          required
          fullWidth
        />

        <Textarea
          label="Message"
          name="message"
          placeholder="Écrivez votre message ici..."
          value={formData.message}
          onChange={handleChange}
          error={errors.message}
          required
          fullWidth
        />

        <div className="text-sm text-ink-soft">
          Vos données servent uniquement à répondre à votre message. En savoir
          plus dans notre{" "}
          <TextLink to={CHEMINS.confidentialite}>politique de confidentialité</TextLink>
          .
        </div>

        <BoutonEnvoi enCours={isSubmitting}>Envoyer le message</BoutonEnvoi>
      </SaisieVerrouillee>
    </form>
  );
};

export default FormContact;
