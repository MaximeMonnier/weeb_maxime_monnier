import { z } from "zod";
import { ChampEmail, ChampsPrenomNom, SaisieVerrouillee } from "../../ui/Input";
import BoutonEnvoi from "../../ui/Button/BoutonEnvoi";
import TextLink from "../Navigation/TextLink";
import { apiFetch } from "../../../lib/api";
import { CHEMINS, LIEN_CONNEXION } from "../../../lib/navigation";
import {
  avecConfirmation,
  schemaEmail,
  schemaNom,
  schemaNouveauMotDePasse,
} from "../../../lib/validationRules";
import { useFormulaire } from "../../../hooks/useFormulaire";
import Alert from "../../ui/Alert/Alert";
import ChampsNouveauMotDePasse from "../Compte/ChampsNouveauMotDePasse";

const schema = avecConfirmation(
  z.object({
    first_name: schemaNom("Le prénom"),
    last_name: schemaNom("Le nom"),
    email: schemaEmail,
    password: schemaNouveauMotDePasse,
    confirmPassword: z.string(),
  }),
  "password",
);

type FormData = z.infer<typeof schema>;

const CHAMPS = ["first_name", "last_name", "email", "password"] as const;

const VALEURS_INITIALES: FormData = {
  first_name: "",
  last_name: "",
  email: "",
  password: "",
  confirmPassword: "",
};

const FormSubscribe = () => {
  const { champ, formError, confirmation, isSubmitting, envoyer } =
    useFormulaire({ schema, valeursInitiales: VALEURS_INITIALES, champs: CHAMPS });

  const send = (values: FormData) =>
    apiFetch<unknown>("/auth/register/", {
      method: "POST",
      body: JSON.stringify({
        first_name: values.first_name,
        last_name: values.last_name,
        email: values.email,
        password: values.password,
      }),
    });

  return (
    <form
      onSubmit={envoyer(send, {
        // Le même texte que l'adresse soit neuve ou déjà prise : l'API ne les distingue pas non plus.
        succes:
          "Inscription reçue. Si l'adresse est nouvelle, un administrateur doit activer le compte avant votre première connexion ; sinon, un email vient d'y être envoyé.",
      })}
      noValidate
    >
      <Alert ton="erreur" message={formError} />
      <Alert ton="succes" message={confirmation} />

      <SaisieVerrouillee enCours={isSubmitting}>
        <ChampsPrenomNom prenom={champ("first_name")} nom={champ("last_name")} />

        <ChampEmail
          {...champ("email")}
          helperText="Nous ne partagerons jamais votre email"
        />

        <ChampsNouveauMotDePasse
          label="Mot de passe"
          confirmationLabel="Confirmer le mot de passe"
          champ={champ("password")}
          confirmationChamp={champ("confirmPassword")}
        />

        <div className="text-sm text-ink-soft">
          En vous inscrivant, vous acceptez nos{" "}
          <TextLink to={CHEMINS.conditions}>conditions d'utilisation</TextLink>{" "}
          et notre{" "}
          <TextLink to={CHEMINS.confidentialite}>
            politique de confidentialité
          </TextLink>
          .
        </div>

        <BoutonEnvoi enCours={isSubmitting} fullWidth>
          Créer mon compte
        </BoutonEnvoi>

        <div className="text-center text-sm text-ink-soft">
          Vous avez déjà un compte ?{" "}
          <TextLink to={LIEN_CONNEXION.to}>{LIEN_CONNEXION.label}</TextLink>
        </div>
      </SaisieVerrouillee>
    </form>
  );
};

export default FormSubscribe;
