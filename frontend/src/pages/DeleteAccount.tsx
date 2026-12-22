import { z } from "zod";
import { apiFetch } from "../lib/api";
import { clearTokens, titulaire } from "../lib/tokens";
import { CHEMINS } from "../lib/navigation";
import { MOT_DE_PASSE_REQUIS, schemaRequis } from "../lib/validationRules";
import { useFormulaire } from "../hooks/useFormulaire";
import { useIsAuthenticated } from "../hooks/useIsAuthenticated";
import BoutonEnvoi from "../components/ui/Button/BoutonEnvoi";
import { SaisieVerrouillee } from "../components/ui/Input";
import PageFormulaire from "../components/ui/Cadre/PageFormulaire";
import Alert from "../components/ui/Alert/Alert";
import ChampMotDePasseActuel from "../components/common/Compte/ChampMotDePasseActuel";
import ReserveAuxMembres from "../components/common/Compte/ReserveAuxMembres";
import TextLink from "../components/common/Navigation/TextLink";

const schema = z.object({ password: schemaRequis(MOT_DE_PASSE_REQUIS) });

type FormData = z.infer<typeof schema>;

const CHAMPS = ["password"] as const;

const VALEURS_INITIALES: FormData = { password: "" };

const DeleteAccount = () => {
  const isAuthenticated = useIsAuthenticated();

  const { register, errors, formError, confirmation, isSubmitting, envoyer } =
    useFormulaire({ schema, valeursInitiales: VALEURS_INITIALES, champs: CHAMPS });

  const send = (values: FormData) =>
    apiFetch<null>("/auth/account/", {
      method: "DELETE",
      body: JSON.stringify({ password: values.password }),
    });

  return (
    <PageFormulaire
      onglet="Supprimer mon compte"
      line1="Supprimer mon compte"
      line2="Une suppression définitive, sans retour possible"
    >
      <Alert ton="erreur" message={formError} focus />
      <Alert ton="succes" message={confirmation} focus />
      {confirmation ? (
        <p className="text-center">
          <TextLink to={CHEMINS.accueil}>Retour à l'accueil</TextLink>
        </p>
      ) : !isAuthenticated ? (
        <ReserveAuxMembres action="pour supprimer votre compte" />
      ) : (
        <form
          onSubmit={(e) => {
            const membre = titulaire();
            return envoyer(send, {
              // Le renouvellement refusé a fermé la session : le formulaire part, ce message reste.
              // Un compte déjà supprimé répond aussi 401 : ne rien affirmer de lui.
              unauthorized:
                "Votre session a expiré : cette demande n'a pas été traitée. Reconnectez-vous pour vérifier votre compte.",
              succes: "Votre compte est supprimé, avec vos articles et vos commentaires.",
              // Après la confirmation : sans jeton la page bascule sur ReserveAuxMembres.
              // Pas `logout()` : le compte supprimé n'a plus de refresh à révoquer.
              // Un autre membre connecté pendant l'envoi garde sa session.
              apresSucces: () => {
                if (membre !== null && titulaire() === membre) clearTokens();
              },
            })(e);
          }}
          noValidate
        >
          <p className="mb-6">
            La suppression est définitive : votre compte, tous les articles que
            vous avez publiés et vos commentaires seront effacés, sans possibilité
            de les récupérer.
          </p>

          <SaisieVerrouillee enCours={isSubmitting}>
            <ChampMotDePasseActuel
              {...register("password")}
              error={errors.password?.message}
              helperText="Redonnez votre mot de passe pour confirmer"
            />

            <BoutonEnvoi enCours={isSubmitting} fullWidth>
              Supprimer définitivement
            </BoutonEnvoi>
          </SaisieVerrouillee>
        </form>
      )}
    </PageFormulaire>
  );
};

export default DeleteAccount;
