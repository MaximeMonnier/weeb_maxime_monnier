import { apiFetch } from "../lib/api";
import { erreursDe, regleEmail } from "../lib/validationRules";
import { useForm } from "../hooks/useForm";
import type { FormErrors } from "../hooks/useForm";
import { ChampEmail } from "../components/ui/Input";
import BoutonEnvoi from "../components/ui/Button/BoutonEnvoi";
import SaisieVerrouillee from "../components/ui/Button/SaisieVerrouillee";
import PageFormulaire from "../components/ui/Cadre/PageFormulaire";
import Alert from "../components/ui/Alert/Alert";

type FormData = { email: string };

const VALEURS_INITIALES: FormData = { email: "" };

const reglesDeSaisie = (formData: FormData): FormErrors<FormData> =>
  erreursDe({ email: regleEmail(formData.email) });

const ForgotPassword = () => {
  const {
    formData,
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
    <PageFormulaire
      onglet="Mot de passe oublié"
      line1="Mot de passe oublié"
      line2="Entrez votre email pour réinitialiser"
    >
      <Alert ton="succes" message={confirmation} focus />
      {confirmation ? null : (
        <form onSubmit={handleSubmit} noValidate>
          <Alert ton="erreur" message={formError} />

          <SaisieVerrouillee enCours={isSubmitting}>
            <ChampEmail
              value={formData.email}
              onChange={handleChange}
              error={errors.email}
            />

            <BoutonEnvoi enCours={isSubmitting} fullWidth>
              Réinitialiser mon mot de passe
            </BoutonEnvoi>
          </SaisieVerrouillee>
        </form>
      )}
    </PageFormulaire>
  );
};

export default ForgotPassword;
