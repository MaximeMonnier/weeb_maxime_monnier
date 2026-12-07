import { apiFetch } from "../lib/api";
import { getRefreshToken, saveTokens } from "../lib/tokens";
import type { Jetons } from "../lib/tokens";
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
import BoutonEnvoi from "../components/ui/Button/BoutonEnvoi";
import SaisieVerrouillee from "../components/ui/Button/SaisieVerrouillee";
import Cadre from "../components/ui/Cadre/Cadre";
import HeroTitle from "../components/ui/Title/HeroTitle";
import TitreDOnglet from "../components/ui/Title/TitreDOnglet";
import ErrorAlert from "../components/ui/Alert/ErrorAlert";
import SuccessAlert from "../components/ui/Alert/SuccessAlert";
import ChampMotDePasseActuel from "../components/common/Compte/ChampMotDePasseActuel";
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
      // Le renouvellement refusé a fermé la session : le formulaire part, ce message reste.
      unauthorized:
        "Votre session a expiré : votre mot de passe n'a pas été changé. Reconnectez-vous, puis recommencez.",
      send: async (values) => {
        const reponse = await apiFetch<Jetons>("/auth/password-change/", {
          method: "POST",
          body: JSON.stringify({
            current_password: values.current_password,
            new_password: values.new_password,
          }),
        });
        // L'API a révoqué tous les refresh du compte : sans ces jetons, la session meurt.
        // Déconnecté pendant l'envoi, on ne rouvre pas la session.
        if (getRefreshToken()) saveTokens(reponse);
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
          <ErrorAlert message={formError} focus />
          {/* Hors du formulaire : une session fermée pendant l'envoi l'emporterait avec lui. */}
          <SuccessAlert message={confirmation} focus={!isAuthenticated} />
          {!isAuthenticated ? (
            <ReserveAuxMembres action="pour changer votre mot de passe" />
          ) : (
            <form onSubmit={handleSubmit}>
              <SaisieVerrouillee enCours={isSubmitting}>
                <ChampMotDePasseActuel
                  name="current_password"
                  label="Mot de passe actuel"
                  value={formData.current_password}
                  error={errors.current_password}
                  onChange={handleChange}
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

                <BoutonEnvoi enCours={isSubmitting} fullWidth>
                  Changer le mot de passe
                </BoutonEnvoi>
              </SaisieVerrouillee>
            </form>
          )}
        </Cadre>
      </div>
    </div>
  );
};

export default ChangePassword;
