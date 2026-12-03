import { useNavigate, useSearchParams } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { statutDe } from "../lib/apiErrors";
import {
  erreursDe,
  regleConfirmation,
  regleNouveauMotDePasse,
} from "../lib/validationRules";
import { useForm } from "../hooks/useForm";
import type { FormErrors } from "../hooks/useForm";
import Button from "../components/ui/Button/Button";
import Cadre from "../components/ui/Cadre/Cadre";
import HeroTitle from "../components/ui/Title/HeroTitle";
import TitreDOnglet from "../components/ui/Title/TitreDOnglet";
import ErrorAlert from "../components/ui/Alert/ErrorAlert";
import ChampsNouveauMotDePasse from "../components/common/Compte/ChampsNouveauMotDePasse";
import TextLink from "../components/common/Navigation/TextLink";
import { CHEMINS, LIEN_CONNEXION } from "../lib/navigation";

// Clé au nom du champ de l'API : `toFormErrors` y range son refus.
type FormData = { new_password: string; confirmPassword: string };

const CHAMPS = ["new_password"] as const;

const VALEURS_INITIALES: FormData = { new_password: "", confirmPassword: "" };

const reglesDeSaisie = (formData: FormData): FormErrors<FormData> =>
  erreursDe({
    new_password: regleNouveauMotDePasse(formData.new_password),
    confirmPassword: regleConfirmation(formData.new_password, formData.confirmPassword),
  });

const ResetPassword = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const uid = searchParams.get("uid");
  const token = searchParams.get("token");

  const { formData, errors, formError, isSubmitting, handleChange, submit } =
    useForm<FormData>(VALEURS_INITIALES);

  const handleSubmit = (e: React.FormEvent) =>
    submit(e, {
      rules: reglesDeSaisie,
      fields: CHAMPS,
      send: async (values) => {
        await apiFetch<{ detail: string }>("/auth/password-reset/confirm/", {
          method: "POST",
          body: JSON.stringify({
            uid,
            token,
            new_password: values.new_password,
          }),
        });
        navigate(LIEN_CONNEXION.to, { replace: true });
      },
      // Seul le 400 hors mot de passe signifie un lien mort : une panne garde son message.
      translate: (refus, err) =>
        !refus.fieldErrors.new_password &&
        statutDe(err) === 400
          ? {
              ...refus,
              formError: "Ce lien est invalide ou a déjà servi. Demandez-en un nouveau.",
            }
          : refus,
    });

  return (
    <div className="container-custom">
      <TitreDOnglet>Nouveau mot de passe</TitreDOnglet>
      <div className="flex flex-col items-center justify-center">
        <HeroTitle
          line1={<>Nouveau mot de passe</>}
          line2="Choisissez le mot de passe de votre compte"
        />

        <Cadre>
          {!uid || !token ? (
            <p className="text-center">
              Ce lien est incomplet. Reprenez depuis la{" "}
              <TextLink to={CHEMINS.motDePasseOublie}>
                demande de réinitialisation
              </TextLink>
              .
            </p>
          ) : (
            <form onSubmit={handleSubmit}>
              <ErrorAlert message={formError} />

              <div className="space-y-6">
                <ChampsNouveauMotDePasse
                  name="new_password"
                  label="Nouveau mot de passe"
                  confirmationLabel="Confirmer le nouveau mot de passe"
                  value={formData.new_password}
                  confirmation={formData.confirmPassword}
                  error={errors.new_password}
                  confirmationError={errors.confirmPassword}
                  onChange={handleChange}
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
                      : "Valider le nouveau mot de passe"}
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

export default ResetPassword;
