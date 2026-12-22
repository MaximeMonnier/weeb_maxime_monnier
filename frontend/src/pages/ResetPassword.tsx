import { useSearchParams } from "react-router-dom";
import { z } from "zod";
import { apiFetch } from "../lib/api";
import { statutDe } from "../lib/apiErrors";
import { clearTokens, decoderBase64Url, titulaire } from "../lib/tokens";
import {
  avecConfirmation,
  schemaNouveauMotDePasse,
} from "../lib/validationRules";
import { useFormulaire } from "../hooks/useFormulaire";
import BoutonEnvoi from "../components/ui/Button/BoutonEnvoi";
import { SaisieVerrouillee } from "../components/ui/Input";
import PageFormulaire from "../components/ui/Cadre/PageFormulaire";
import Alert from "../components/ui/Alert/Alert";
import ChampsNouveauMotDePasse from "../components/common/Compte/ChampsNouveauMotDePasse";
import TextLink from "../components/common/Navigation/TextLink";
import { CHEMINS, LIEN_CONNEXION } from "../lib/navigation";

// Clé au nom du champ de l'API : `toFormErrors` y range son refus.
const schema = avecConfirmation(
  z.object({ new_password: schemaNouveauMotDePasse, confirmPassword: z.string() }),
  "new_password",
);

type FormData = z.infer<typeof schema>;

const CHAMPS = ["new_password"] as const;

const VALEURS_INITIALES: FormData = { new_password: "", confirmPassword: "" };

// Un `uid` illisible ne désigne personne.
function membreDuLien(uid: string): string | null {
  try {
    return decoderBase64Url(uid);
  } catch {
    return null;
  }
}

const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const uid = searchParams.get("uid");
  const token = searchParams.get("token");

  const { register, errors, formError, confirmation, isSubmitting, envoyer } =
    useFormulaire({ schema, valeursInitiales: VALEURS_INITIALES, champs: CHAMPS });

  const send = (values: FormData) =>
    apiFetch<{ detail: string }>("/auth/password-reset/confirm/", {
      method: "POST",
      body: JSON.stringify({
        uid,
        token,
        new_password: values.new_password,
      }),
    });

  return (
    <PageFormulaire
      onglet="Nouveau mot de passe"
      line1="Nouveau mot de passe"
      line2="Choisissez le mot de passe de votre compte"
    >
      <Alert ton="succes" message={confirmation} focus />
      {!uid || !token ? (
        <p className="text-center">
          Ce lien est incomplet. Reprenez depuis la{" "}
          <TextLink to={CHEMINS.motDePasseOublie}>
            demande de réinitialisation
          </TextLink>
          .
        </p>
      ) : confirmation ? (
        <p className="text-center">
          <TextLink to={LIEN_CONNEXION.to}>{LIEN_CONNEXION.label}</TextLink>
        </p>
      ) : (
        <>
          <form
            onSubmit={envoyer(send, {
              succes: "Votre mot de passe est modifié.",
              // Le serveur a révoqué les refresh du membre du lien : sa session ici ne tient plus.
              apresSucces: () => {
                const membre = membreDuLien(uid);
                if (membre !== null && titulaire() === membre) clearTokens();
              },
              // Seul le 400 hors mot de passe signifie un lien mort : une panne garde son message.
              translate: (refus, err) =>
                !refus.fieldErrors.new_password &&
                statutDe(err) === 400
                  ? {
                      ...refus,
                      formError:
                        "Ce lien est invalide ou a déjà servi. Demandez-en un nouveau.",
                    }
                  : refus,
            })}
            noValidate
          >
            <Alert ton="erreur" message={formError} />

            <SaisieVerrouillee enCours={isSubmitting}>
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
                Valider le nouveau mot de passe
              </BoutonEnvoi>
            </SaisieVerrouillee>
          </form>

          <p className="mt-6 text-center text-sm">
            <TextLink to={CHEMINS.motDePasseOublie}>
              Demander un nouveau lien
            </TextLink>
          </p>
        </>
      )}
    </PageFormulaire>
  );
};

export default ResetPassword;
