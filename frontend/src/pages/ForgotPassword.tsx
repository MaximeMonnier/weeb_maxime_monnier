import { useState } from "react";
import { apiFetch } from "../lib/api";
import { erreursDe, regleEmail } from "../lib/validationRules";
import { useForm } from "../hooks/useForm";
import type { FormErrors } from "../hooks/useForm";
import { Input } from "../components/ui/Input";
import Button from "../components/ui/Button/Button";
import Cadre from "../components/ui/Cadre/Cadre";
import HeroTitle from "../components/ui/Title/HeroTitle";
import TitreDOnglet from "../components/ui/Title/TitreDOnglet";
import ErrorAlert from "../components/ui/Alert/ErrorAlert";
import SuccessAlert from "../components/ui/Alert/SuccessAlert";

type FormData = { email: string };

const VALEURS_INITIALES: FormData = { email: "" };

const reglesDeSaisie = (formData: FormData): FormErrors<FormData> =>
  erreursDe({ email: regleEmail(formData.email) });

const ForgotPassword = () => {
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const { formData, errors, formError, isSubmitting, handleChange, submit } =
    useForm<FormData>(VALEURS_INITIALES);

  const handleSubmit = (e: React.FormEvent) =>
    submit(e, {
      rules: reglesDeSaisie,
      fields: ["email"],
      send: async (values) => {
        const data = await apiFetch<{ detail: string }>("/auth/password-reset/", {
          method: "POST",
          body: JSON.stringify({ email: values.email }),
        });
        setConfirmation(data.detail);
      },
    });

  return (
    <div className="container-custom">
      <TitreDOnglet>Mot de passe oublié</TitreDOnglet>
      <div className="flex flex-col items-center justify-center">
        <HeroTitle
          line1={<>Mot de passe oublié</>}
          line2="Entrez votre email pour réinitialiser"
        />

        <Cadre>
          <SuccessAlert message={confirmation} />
          {confirmation ? null : (
            <form onSubmit={handleSubmit} noValidate>
              <ErrorAlert message={formError} />

              <div className="space-y-6">
                <Input
                  label="Adresse email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="jean.dupont@example.com"
                  value={formData.email}
                  onChange={handleChange}
                  error={errors.email}
                  required
                  fullWidth
                />

                <div className="flex justify-center">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    disabled={isSubmitting}
                    fullWidth
                  >
                    {isSubmitting
                      ? "Veuillez patienter…"
                      : "Réinitialiser mon mot de passe"}
                  </Button>
                </div>
              </div>
            </form>
          )}
        </Cadre>
      </div>
    </div>
  );
};

export default ForgotPassword;
