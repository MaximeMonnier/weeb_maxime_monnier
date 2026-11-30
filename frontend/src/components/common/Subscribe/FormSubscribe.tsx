import { useState } from "react";
import { Link } from "react-router-dom";
import { Input } from "../../ui/Input";
import Button from "../../ui/Button/Button";
import { apiFetch } from "../../../lib/api";
import {
  NOM_REQUIS,
  PRENOM_REQUIS,
  erreursDe,
  regleConfirmation,
  regleEmail,
  regleNouveauMotDePasse,
  regleRequise,
} from "../../../lib/validationRules";
import { useForm } from "../../../hooks/useForm";
import type { FormErrors } from "../../../hooks/useForm";
import ErrorAlert from "../../ui/Alert/ErrorAlert";
import ChampsNouveauMotDePasse from "../Compte/ChampsNouveauMotDePasse";

type FormData = {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  confirmPassword: string;
};

const CHAMPS = ["first_name", "last_name", "email", "password"] as const;

const VALEURS_INITIALES: FormData = {
  first_name: "",
  last_name: "",
  email: "",
  password: "",
  confirmPassword: "",
};

const reglesDeSaisie = (formData: FormData): FormErrors<FormData> =>
  erreursDe({
    first_name: regleRequise(formData.first_name, PRENOM_REQUIS),
    last_name: regleRequise(formData.last_name, NOM_REQUIS),
    email: regleEmail(formData.email),
    password: regleNouveauMotDePasse(formData.password),
    confirmPassword: regleConfirmation(formData.password, formData.confirmPassword),
  });

const FormSubscribe = () => {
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
        setConfirmation(null);
        await apiFetch("/auth/register/", {
          method: "POST",
          body: JSON.stringify({
            first_name: values.first_name,
            last_name: values.last_name,
            email: values.email,
            password: values.password,
          }),
        });
        setFormData(VALEURS_INITIALES);
        // Le même texte que l'adresse soit neuve ou déjà prise : l'API ne les distingue pas non plus.
        setConfirmation(
          "Inscription reçue. Si l'adresse est nouvelle, un administrateur doit activer le compte avant votre première connexion ; sinon, un email vient d'y être envoyé.",
        );
      },
    });

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-2xl my-8 border border-line p-6 rounded-lg"
    >
      <ErrorAlert message={formError} />
      {/* Toujours monté : une région live apparue avec son texte n'est pas annoncée. */}
      <p role="status" className="form-alert-success">
        {confirmation}
      </p>

      <div className="space-y-6">
        <div className="flex gap-4">
          <Input
            label="Prénom"
            name="first_name"
            type="text"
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

        <ChampsNouveauMotDePasse
          name="password"
          label="Mot de passe"
          confirmationLabel="Confirmer le mot de passe"
          value={formData.password}
          confirmation={formData.confirmPassword}
          error={errors.password}
          confirmationError={errors.confirmPassword}
          onChange={handleChange}
        />

        <div className="text-sm text-ink-soft">
          En vous inscrivant, vous acceptez nos{" "}
          <Link
            to="/terms"
            className="text-accent hover:underline focus-ring-primary rounded"
          >
            conditions d'utilisation
          </Link>{" "}
          et notre{" "}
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
            disabled={isSubmitting}
            fullWidth
          >
            {isSubmitting ? "Création du compte..." : "Créer mon compte"}
          </Button>
        </div>

        <div className="text-center text-sm text-ink-soft">
          Vous avez déjà un compte ?{" "}
          <Link
            to="/login"
            className="text-accent hover:underline focus-ring-primary rounded"
          >
            Se connecter
          </Link>
        </div>
      </div>
    </form>
  );
};

export default FormSubscribe;
