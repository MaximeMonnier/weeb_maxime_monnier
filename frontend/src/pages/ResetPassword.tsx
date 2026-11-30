import { Link, useNavigate, useSearchParams } from "react-router-dom";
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
import HeroTitle from "../components/ui/Title/HeroTitle";
import ErrorAlert from "../components/ui/Alert/ErrorAlert";
import ChampsNouveauMotDePasse from "../components/common/Compte/ChampsNouveauMotDePasse";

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
        navigate("/login", { replace: true });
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
    <div className="container-custom mt-32">
      <div className="flex flex-col items-center justify-center">
        <HeroTitle
          line1={<>Nouveau mot de passe</>}
          line2="Choisissez le mot de passe de votre compte"
        />

        <div className="w-full max-w-md my-8 border border-line p-6 rounded-lg">
          {!uid || !token ? (
            <p className="text-center">
              Ce lien est incomplet. Reprenez depuis la{" "}
              <Link
                to="/forgot-password"
                className="text-accent hover:underline focus-ring-primary rounded"
              >
                demande de réinitialisation
              </Link>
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
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
