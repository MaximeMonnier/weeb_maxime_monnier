import { ChampEmail, SaisieVerrouillee } from "../../ui/Input";
import BoutonEnvoi from "../../ui/Button/BoutonEnvoi";
import TextLink from "../Navigation/TextLink";
import ChampMotDePasseActuel from "../Compte/ChampMotDePasseActuel";
import { apiFetch } from "../../../lib/api";
import {
  CHEMINS,
  LIEN_INSCRIPTION,
  cheminDOrigine,
} from "../../../lib/navigation";
import { MOT_DE_PASSE_REQUIS, schemaEmail, schemaRequis } from "../../../lib/validationRules";
import { oublierLesListes } from "../../../lib/memoireDesListes";
import { saveTokens } from "../../../lib/tokens";
import type { Jetons } from "../../../lib/tokens";
import { useFormulaire } from "../../../hooks/useFormulaire";
import { useNavigationSiMonte } from "../../../hooks/useNavigationSiMonte";
import Alert from "../../ui/Alert/Alert";
import { useLocation } from "react-router-dom";
import { z } from "zod";

const schema = z.object({
  email: schemaEmail,
  password: schemaRequis(MOT_DE_PASSE_REQUIS),
});

type FormData = z.infer<typeof schema>;

const CHAMPS = ["email", "password"] as const;

const VALEURS_INITIALES: FormData = {
  email: "",
  password: "",
};

const FormLogin = () => {
  const navigate = useNavigationSiMonte();
  const { state } = useLocation();

  const { register, errors, formError, isSubmitting, envoyer } = useFormulaire({
    schema,
    valeursInitiales: VALEURS_INITIALES,
    champs: CHAMPS,
  });

  const send = async (values: FormData) => {
    const data = await apiFetch<Jetons>("/auth/login/", {
      method: "POST",
      body: JSON.stringify({
        email: values.email,
        password: values.password,
      }),
    });
    // La page reste ouverte à un membre connecté : un autre lirait ses brouillons par « Précédent ».
    oublierLesListes();
    saveTokens(data);
    // replace : « Précédent » rouvrirait la connexion d'une session déjà ouverte.
    navigate(cheminDOrigine(state) ?? CHEMINS.accueil, { replace: true });
  };

  return (
    <form
      onSubmit={envoyer(send, {
        // Mot de passe faux et compte inactif donnent le même 401, exprès : pas d'énumération.
        unauthorized:
          "Connexion impossible. Vérifiez votre email et votre mot de passe ; un compte tout juste créé doit d'abord être validé par un administrateur.",
      })}
      noValidate
    >
      <Alert ton="erreur" message={formError} />

      <SaisieVerrouillee enCours={isSubmitting}>
        <ChampEmail
          {...register("email")}
          error={errors.email?.message}
        />

        <ChampMotDePasseActuel
          {...register("password")}
          error={errors.password?.message}
        />

        <div className="flex justify-end">
          <TextLink to={CHEMINS.motDePasseOublie} className="text-sm">
            Mot de passe oublié ?
          </TextLink>
        </div>

        <BoutonEnvoi enCours={isSubmitting} fullWidth>
          Se connecter
        </BoutonEnvoi>

        <div className="text-center text-sm text-ink-soft">
          Pas encore de compte ?{" "}
          <TextLink to={LIEN_INSCRIPTION.to}>{LIEN_INSCRIPTION.label}</TextLink>
        </div>
      </SaisieVerrouillee>
    </form>
  );
};

export default FormLogin;
