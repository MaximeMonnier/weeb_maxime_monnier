import { z } from "zod";
import { apiFetch } from "../lib/api";
import { schemaEmail } from "../lib/validationRules";
import { useFormulaire } from "../hooks/useFormulaire";
import { ChampEmail, SaisieVerrouillee } from "../components/ui/Input";
import BoutonEnvoi from "../components/ui/Button/BoutonEnvoi";
import PageFormulaire from "../components/ui/Cadre/PageFormulaire";
import Alert from "../components/ui/Alert/Alert";

const schema = z.object({ email: schemaEmail });

type FormData = z.infer<typeof schema>;

const VALEURS_INITIALES: FormData = { email: "" };

const CHAMPS = ["email"] as const;

const ForgotPassword = () => {
  const { register, errors, formError, confirmation, isSubmitting, envoyer } =
    useFormulaire({ schema, valeursInitiales: VALEURS_INITIALES, champs: CHAMPS });

  const send = (values: FormData) =>
    apiFetch<{ detail: string }>("/auth/password-reset/", {
      method: "POST",
      body: JSON.stringify({ email: values.email }),
    });

  return (
    <PageFormulaire
      onglet="Mot de passe oublié"
      line1="Mot de passe oublié"
      line2="Entrez votre email pour réinitialiser"
    >
      <Alert ton="succes" message={confirmation} focus />
      {confirmation ? null : (
        <form onSubmit={envoyer(send, { succes: (r) => r.detail })} noValidate>
          <Alert ton="erreur" message={formError} />

          <SaisieVerrouillee enCours={isSubmitting}>
            <ChampEmail
              {...register("email")}
              error={errors.email?.message}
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
