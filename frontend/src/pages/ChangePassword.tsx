import { useState } from "react";
import { apiFetch } from "../lib/api";
import { saveTokens } from "../lib/tokens";
import {
  MOT_DE_PASSE_ACTUEL_REQUIS,
  erreursDe,
  regleConfirmation,
  regleNouveauMotDePasse,
  regleRequise,
} from "../lib/validationRules";
import { useForm } from "../hooks/useForm";
import type { FormErrors } from "../hooks/useForm";
import { useIsAuthenticated } from "../hooks/useIsAuthenticated";
import { Input } from "../components/ui/Input";
import Button from "../components/ui/Button/Button";
import Cadre from "../components/ui/Cadre/Cadre";
import HeroTitle from "../components/ui/Title/HeroTitle";
import TitreDOnglet from "../components/ui/Title/TitreDOnglet";
import ErrorAlert from "../components/ui/Alert/ErrorAlert";
import SuccessAlert from "../components/ui/Alert/SuccessAlert";
import ChampsNouveauMotDePasse from "../components/common/Compte/ChampsNouveauMotDePasse";
import ReserveAuxMembres from "../components/common/Compte/ReserveAuxMembres";

type FormData = {
  current_password: string;
  new_password: string;
  confirmPassword: string;
};

const CHAMPS = ["current_password", "new_password"] as const;

const VALEURS_INITIALES: FormData = {
  current_password: "",
  new_password: "",
  confirmPassword: "",
};

const reglesDeSaisie = (formData: FormData): FormErrors<FormData> =>
  erreursDe({
    current_password: regleRequise(formData.current_password, MOT_DE_PASSE_ACTUEL_REQUIS),
    new_password: regleNouveauMotDePasse(formData.new_password),
    confirmPassword: regleConfirmation(formData.new_password, formData.confirmPassword),
  });

const ChangePassword = () => {
  const isAuthenticated = useIsAuthenticated();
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
        const reponse = await apiFetch<{ access: string; refresh: string }>(
          "/auth/password-change/",
          {
            method: "POST",
            body: JSON.stringify({
              current_password: values.current_password,
              new_password: values.new_password,
            }),
          },
        );
        // L'API a révoqué tous les refresh du compte : sans ces jetons, la session meurt.
        saveTokens(reponse);
        setFormData(VALEURS_INITIALES);
        setConfirmation(
          "Votre mot de passe est modifié. Vos autres appareils devront se reconnecter.",
        );
      },
    });

  return (
    <div className="container-custom">
      <TitreDOnglet>Changer de mot de passe</TitreDOnglet>
      <div className="flex flex-col items-center justify-center">
        <HeroTitle
          line1={<>Changer de mot de passe</>}
          line2="Sans vous déconnecter ni attendre d'email"
        />

        <Cadre>
          {!isAuthenticated ? (
            <ReserveAuxMembres action="pour changer votre mot de passe" />
          ) : (
            <form onSubmit={handleSubmit}>
              <ErrorAlert message={formError} />
              <SuccessAlert message={confirmation} />

              <div className="space-y-6">
                <Input
                  label="Mot de passe actuel"
                  name="current_password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={formData.current_password}
                  onChange={handleChange}
                  error={errors.current_password}
                  required
                  fullWidth
                />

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
                    {isSubmitting ? "Veuillez patienter…" : "Changer le mot de passe"}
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

export default ChangePassword;
