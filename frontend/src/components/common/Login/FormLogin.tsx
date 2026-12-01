import { Input } from "../../ui/Input";
import Button from "../../ui/Button/Button";
import TextLink from "../Navigation/TextLink";
import { apiFetch } from "../../../lib/api";
import { CHEMINS, LIEN_INSCRIPTION } from "../../../lib/navigation";
import {
  MOT_DE_PASSE_REQUIS,
  erreursDe,
  regleEmail,
  regleRequise,
} from "../../../lib/validationRules";
import { saveTokens } from "../../../lib/tokens";
import { useForm } from "../../../hooks/useForm";
import type { FormErrors } from "../../../hooks/useForm";
import ErrorAlert from "../../ui/Alert/ErrorAlert";
import { useLocation, useNavigate } from "react-router-dom";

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

// L'analyseur d'adresses lit `/\x` comme `//x` et retire tabulations et sauts de ligne :
// seule l'origine qu'il calcule dit si le chemin reste sur le site.
function estUnCheminInterne(chemin: string): boolean {
  const { origin } = window.location;
  return chemin.startsWith("/") && new URL(chemin, origin).origin === origin;
}

function cheminDOrigine(etat: unknown): string | null {
  if (typeof etat !== "object" || etat === null || !("depuis" in etat)) {
    return null;
  }
  const { depuis } = etat;
  return typeof depuis === "string" && estUnCheminInterne(depuis)
    ? depuis
    : null;
}

const FormLogin = () => {
  const navigate = useNavigate();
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
        const data = await apiFetch<{ access: string; refresh: string }>(
          "/auth/login/",
          {
            method: "POST",
            body: JSON.stringify({
              email: values.email,
              password: values.password,
            }),
          },
        );
        saveTokens(data);
        navigate(cheminDOrigine(state) ?? CHEMINS.accueil);
      },
    });

  return (
    <form onSubmit={handleSubmit} noValidate>
      <ErrorAlert message={formError} />

      <div className="space-y-6">
        <Input
          label="Adresse email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="jean.dupont@example.com"
          value={formData.email}
          onChange={handleChange}
          error={errors.email}
          required
          fullWidth
        />

        <Input
          label="Mot de passe"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          value={formData.password}
          onChange={handleChange}
          error={errors.password}
          required
          fullWidth
        />

        <div className="flex justify-end">
          <TextLink to={CHEMINS.motDePasseOublie} className="text-sm">
            Mot de passe oublié ?
          </TextLink>
        </div>

        <div className="flex justify-center">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={isSubmitting}
            fullWidth
          >
            {isSubmitting ? "Connexion..." : "Se connecter"}
          </Button>
        </div>

        <div className="text-center text-sm text-ink-soft">
          Pas encore de compte ?{" "}
          <TextLink to={LIEN_INSCRIPTION.to}>{LIEN_INSCRIPTION.label}</TextLink>
        </div>
      </div>
    </form>
  );
};

export default FormLogin;
