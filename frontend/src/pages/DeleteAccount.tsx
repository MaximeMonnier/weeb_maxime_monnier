import { apiFetch } from "../lib/api";
import { clearTokens } from "../lib/tokens";
import { CHEMINS } from "../lib/navigation";
import { MOT_DE_PASSE_REQUIS, erreursDe, regleRequise } from "../lib/validationRules";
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
import ReserveAuxMembres from "../components/common/Compte/ReserveAuxMembres";
import TextLink from "../components/common/Navigation/TextLink";

type FormData = { password: string };

const CHAMPS = ["password"] as const;

const VALEURS_INITIALES: FormData = { password: "" };

const reglesDeSaisie = (formData: FormData): FormErrors<FormData> =>
  erreursDe({ password: regleRequise(formData.password, MOT_DE_PASSE_REQUIS) });

const DeleteAccount = () => {
  const isAuthenticated = useIsAuthenticated();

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
      fields: CHAMPS,
      // Le renouvellement refusé a fermé la session : le formulaire part, ce message reste.
      // Un compte déjà supprimé répond aussi 401 : ne rien affirmer de lui.
      unauthorized:
        "Votre session a expiré : cette demande n'a pas été traitée. Reconnectez-vous pour vérifier votre compte.",
      send: async (values) => {
        await apiFetch<null>("/auth/account/", {
          method: "DELETE",
          body: JSON.stringify({ password: values.password }),
        });
        setConfirmation(
          "Votre compte est supprimé, avec vos articles et vos commentaires.",
        );
        // Pas `logout()` : le compte supprimé n'a plus de refresh à révoquer.
        clearTokens();
      },
    });

  return (
    <div className="container-custom">
      <TitreDOnglet>Supprimer mon compte</TitreDOnglet>
      <div className="flex flex-col items-center justify-center">
        <HeroTitle
          line1={<>Supprimer mon compte</>}
          line2="Une suppression définitive, sans retour possible"
        />

        <Cadre>
          <ErrorAlert message={formError} focus />
          <SuccessAlert message={confirmation} focus />
          {confirmation ? (
            <p className="text-center">
              <TextLink to={CHEMINS.accueil}>Retour à l'accueil</TextLink>
            </p>
          ) : !isAuthenticated ? (
            <ReserveAuxMembres action="pour supprimer votre compte" />
          ) : (
            <form onSubmit={handleSubmit}>
              <p className="mb-6">
                La suppression est définitive : votre compte, tous les articles que
                vous avez publiés et vos commentaires seront effacés, sans possibilité
                de les récupérer.
              </p>

              <SaisieVerrouillee enCours={isSubmitting}>
                <ChampMotDePasseActuel
                  name="password"
                  value={formData.password}
                  error={errors.password}
                  helperText="Redonnez votre mot de passe pour confirmer"
                  onChange={handleChange}
                />

                <BoutonEnvoi enCours={isSubmitting} fullWidth>
                  Supprimer définitivement
                </BoutonEnvoi>
              </SaisieVerrouillee>
            </form>
          )}
        </Cadre>
      </div>
    </div>
  );
};

export default DeleteAccount;
