import { ChampEmail } from "../../ui/Input";
import BoutonEnvoi from "../../ui/Button/BoutonEnvoi";
import SaisieVerrouillee from "../../ui/Button/SaisieVerrouillee";
import TextLink from "../Navigation/TextLink";
import ChampMotDePasseActuel from "../Compte/ChampMotDePasseActuel";
import { apiFetch } from "../../../lib/api";
import {
  CHEMINS,
  LIEN_INSCRIPTION,
  cheminDOrigine,
} from "../../../lib/navigation";
import {
  MOT_DE_PASSE_REQUIS,
  erreursDe,
  regleEmail,
  regleRequise,
} from "../../../lib/validationRules";
import { oublierLesListes } from "../../../lib/memoireDesListes";
import { saveTokens } from "../../../lib/tokens";
import type { Jetons } from "../../../lib/tokens";
import { useForm } from "../../../hooks/useForm";
import { useNavigationSiMonte } from "../../../hooks/useNavigationSiMonte";
import type { FormErrors } from "../../../hooks/useForm";
import ErrorAlert from "../../ui/Alert/ErrorAlert";
import { useLocation } from "react-router-dom";

type FormData = {
  email: string;
  password: string;
};

const CHAMPS = ["email", "password"] as const;

const VALEURS_INITIALES: FormData = {
  email: "",
  password: "",
};

const reglesDeSaisie = (formData: FormData): FormErrors<FormData> =>
  erreursDe({
    email: regleEmail(formData.email),
    password: regleRequise(formData.password, MOT_DE_PASSE_REQUIS),
  });

const FormLogin = () => {
  const navigate = useNavigationSiMonte();
  const { state } = useLocation();

  const { formData, errors, formError, isSubmitting, handleChange, submit } =
    useForm<FormData>(VALEURS_INITIALES);

  const handleSubmit = (e: React.FormEvent) =>
    submit(e, {
      rules: reglesDeSaisie,
      fields: CHAMPS,
      // Mot de passe faux et compte inactif donnent le même 401, exprès : pas d'énumération.
      unauthorized:
        "Connexion impossible. Vérifiez votre email et votre mot de passe ; un compte tout juste créé doit d'abord être validé par un administrateur.",
      send: async (values) => {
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
      },
    });

  return (
    <form onSubmit={handleSubmit} noValidate>
      <ErrorAlert message={formError} />

      <SaisieVerrouillee enCours={isSubmitting}>
        <ChampEmail
          value={formData.email}
          onChange={handleChange}
          error={errors.email}
        />

        <ChampMotDePasseActuel
          name="password"
          value={formData.password}
          error={errors.password}
          onChange={handleChange}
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
