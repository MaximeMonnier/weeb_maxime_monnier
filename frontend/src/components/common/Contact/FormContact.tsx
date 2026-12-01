import { useState } from "react";
import { Link } from "react-router-dom";
import { Input, Textarea } from "../../ui/Input";
import Button from "../../ui/Button/Button";
import { apiFetch } from "../../../lib/api";
import {
  NOM_REQUIS,
  PRENOM_REQUIS,
  erreursDe,
  regleEmail,
  regleRequise,
  regleTexteMinimal,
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
    message: regleTexteMinimal(formData.message, "Le message"),
  });

const FormContact = () => {
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const {
    formData,
    setFormData,
    errors,
    formError,
    isSubmitting,
    handleChange,
    submit,
  } = useForm<FormData>(VALEURS_INITIALES, {
    onChange: () => setConfirmation(null),
  });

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

      <div className="space-y-6">
        <div className="flex gap-4">
          <Input
            label="Prénom"
            name="first_name"
            type="text"
            autoComplete="given-name"
            placeholder="Jean"
            value={formData.first_name}
            onChange={handleChange}
            error={errors.first_name}
            required
            fullWidth
          />
          <Input
            label="Nom"
            name="last_name"
            type="text"
            autoComplete="family-name"
            placeholder="Dupont"
            value={formData.last_name}
            onChange={handleChange}
            error={errors.last_name}
            required
            fullWidth
          />
        </div>

        <Input
          label="Adresse email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="jean.dupont@example.com"
          value={formData.email}
          onChange={handleChange}
          error={errors.email}
          helperText="Nous ne partagerons jamais votre email"
          required
          fullWidth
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
          <Link
            to="/privacy"
            className="text-accent hover:underline focus-ring-primary rounded"
          >
            politique de confidentialité
          </Link>
          .
        </div>

        <div className="flex justify-center">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            // Sans verrou, un double clic entame le quota de cinq messages par heure.
            disabled={isSubmitting}
          >
            {isSubmitting ? "Envoi en cours..." : "Envoyer le message"}
          </Button>
        </div>
      </div>
    </form>
  );
};

export default FormContact;
