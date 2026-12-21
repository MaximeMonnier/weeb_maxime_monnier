import { z } from "zod";
import { ChampEmail, ChampsPrenomNom, SaisieVerrouillee } from "../../ui/Input";
import BoutonEnvoi from "../../ui/Button/BoutonEnvoi";
import TextLink from "../Navigation/TextLink";
import { apiFetch } from "../../../lib/api";
import { CHEMINS, LIEN_CONNEXION } from "../../../lib/navigation";
import {
  NOM_REQUIS,
  PRENOM_REQUIS,
  avecConfirmation,
  schemaEmail,
  schemaNouveauMotDePasse,
  schemaRequis,
} from "../../../lib/validationRules";
import { useFormulaire } from "../../../hooks/useFormulaire";
import Alert from "../../ui/Alert/Alert";
import ChampsNouveauMotDePasse from "../Compte/ChampsNouveauMotDePasse";

const schema = avecConfirmation(
  z.object({
    first_name: schemaRequis(PRENOM_REQUIS),
    last_name: schemaRequis(NOM_REQUIS),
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
  const { register, errors, formError, confirmation, isSubmitting, envoyer } =
    useFormulaire({ schema, valeursInitiales: VALEURS_INITIALES, champs: CHAMPS });

  const send = (values: FormData) =>
    apiFetch("/auth/register/", {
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
        <ChampsPrenomNom
          prenom={{ ...register("first_name"), error: errors.first_name?.message }}
          nom={{ ...register("last_name"), error: errors.last_name?.message }}
        />

        <ChampEmail
          {...register("email")}
          error={errors.email?.message}
          helperText="Nous ne partagerons jamais votre email"
        />

        <ChampsNouveauMotDePasse
          name="password"
          label="Mot de passe"
          confirmationLabel="Confirmer le mot de passe"
          champ={{ ...register("password"), error: errors.password?.message }}
          confirmationChamp={{
            ...register("confirmPassword"),
            error: errors.confirmPassword?.message,
          }}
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
