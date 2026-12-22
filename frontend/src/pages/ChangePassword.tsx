import { z } from "zod";
import { apiFetch } from "../lib/api";
import { saveTokens, titulaire } from "../lib/tokens";
import type { Jetons } from "../lib/tokens";
import {
  MOT_DE_PASSE_ACTUEL_REQUIS,
  avecConfirmation,
  schemaNouveauMotDePasse,
  schemaRequis,
} from "../lib/validationRules";
import { useFormulaire } from "../hooks/useFormulaire";
import { useIsAuthenticated } from "../hooks/useIsAuthenticated";
import BoutonEnvoi from "../components/ui/Button/BoutonEnvoi";
import { SaisieVerrouillee } from "../components/ui/Input";
import PageFormulaire from "../components/ui/Cadre/PageFormulaire";
import Alert from "../components/ui/Alert/Alert";
import ChampMotDePasseActuel from "../components/common/Compte/ChampMotDePasseActuel";
import ChampsNouveauMotDePasse from "../components/common/Compte/ChampsNouveauMotDePasse";
import ReserveAuxMembres from "../components/common/Compte/ReserveAuxMembres";

const schema = avecConfirmation(
  z.object({
    current_password: schemaRequis(MOT_DE_PASSE_ACTUEL_REQUIS),
    new_password: schemaNouveauMotDePasse,
    confirmPassword: z.string(),
  }),
  "new_password",
);

type FormData = z.infer<typeof schema>;

const CHAMPS = ["current_password", "new_password"] as const;

const VALEURS_INITIALES: FormData = {
  current_password: "",
  new_password: "",
  confirmPassword: "",
};

const ChangePassword = () => {
  const isAuthenticated = useIsAuthenticated();

  const { register, errors, formError, confirmation, isSubmitting, envoyer } =
    useFormulaire({ schema, valeursInitiales: VALEURS_INITIALES, champs: CHAMPS });

  const send = async (values: FormData) => {
    const membre = titulaire();
    const reponse = await apiFetch<Jetons>("/auth/password-change/", {
      method: "POST",
      body: JSON.stringify({
        current_password: values.current_password,
        new_password: values.new_password,
      }),
    });
    // L'API a révoqué tous les refresh du compte : sans ces jetons, la session meurt.
    // Déconnecté ou remplacé par un autre membre pendant l'envoi : ils ne sont pas posés.
    if (membre !== null && titulaire() === membre) saveTokens(reponse);
  };

  return (
    <PageFormulaire
      onglet="Changer de mot de passe"
      line1="Changer de mot de passe"
      line2="Sans vous déconnecter ni attendre d'email"
    >
      <Alert ton="erreur" message={formError} focus />
      {/* Hors du formulaire : une session fermée pendant l'envoi l'emporterait avec lui. */}
      <Alert ton="succes" message={confirmation} focus={!isAuthenticated} />
      {!isAuthenticated ? (
        <ReserveAuxMembres action="pour changer votre mot de passe" />
      ) : (
        <form
          onSubmit={envoyer(send, {
            // Le renouvellement refusé a fermé la session : le formulaire part, ce message reste.
            unauthorized:
              "Votre session a expiré : votre mot de passe n'a pas été changé. Reconnectez-vous, puis recommencez.",
            succes:
              "Votre mot de passe est modifié. Vos autres appareils devront se reconnecter.",
          })}
          noValidate
        >
          <SaisieVerrouillee enCours={isSubmitting}>
            <ChampMotDePasseActuel
              label="Mot de passe actuel"
              {...register("current_password")}
              error={errors.current_password?.message}
            />

            <ChampsNouveauMotDePasse
              name="new_password"
              label="Nouveau mot de passe"
              confirmationLabel="Confirmer le nouveau mot de passe"
              champ={{ ...register("new_password"), error: errors.new_password?.message }}
              confirmationChamp={{
                ...register("confirmPassword"),
                error: errors.confirmPassword?.message,
              }}
            />

            <BoutonEnvoi enCours={isSubmitting} fullWidth>
              Changer le mot de passe
            </BoutonEnvoi>
          </SaisieVerrouillee>
        </form>
      )}
    </PageFormulaire>
  );
};

export default ChangePassword;
