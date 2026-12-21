import { z } from "zod";
import { ChampEmail, ChampsPrenomNom, Input, SaisieVerrouillee, Textarea } from "../../ui/Input";
import BoutonEnvoi from "../../ui/Button/BoutonEnvoi";
import TextLink from "../Navigation/TextLink";
import { apiFetch } from "../../../lib/api";
import { CHEMINS } from "../../../lib/navigation";
import {
  MESSAGE_LONGUEUR_MAX,
  NOM_LONGUEUR_MAX,
  schemaEmail,
  schemaNom,
  schemaTexte,
} from "../../../lib/validationRules";
import { useFormulaire } from "../../../hooks/useFormulaire";
import Alert from "../../ui/Alert/Alert";

const schema = z.object({
  first_name: schemaNom("Le prénom"),
  last_name: schemaNom("Le nom"),
  email: schemaEmail,
  subject: schemaNom("Le sujet"),
  message: schemaTexte("Le message", MESSAGE_LONGUEUR_MAX),
});

type FormData = z.infer<typeof schema>;

const CHAMPS = [
  "first_name",
  "last_name",
  "email",
  "subject",
  "message",
] as const;

const VALEURS_INITIALES: FormData = {
  first_name: "",
  last_name: "",
  email: "",
  subject: "",
  message: "",
};

const FormContact = () => {
  const { register, errors, formError, confirmation, isSubmitting, envoyer } =
    useFormulaire({ schema, valeursInitiales: VALEURS_INITIALES, champs: CHAMPS });

  const send = (values: FormData) =>
    apiFetch("/contact/", {
      method: "POST",
      body: JSON.stringify({
        first_name: values.first_name,
        last_name: values.last_name,
        email: values.email,
        subject: values.subject,
        message: values.message,
      }),
    });

  // noValidate : la bulle du navigateur sur type="email" passerait avant la règle, son message et le focus.
  return (
    <form
      onSubmit={envoyer(send, {
        succes: "Votre message est parti. Nous vous répondrons par email.",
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

        <Input
          label="Sujet"
          type="text"
          placeholder="Objet de votre message"
          maxLength={NOM_LONGUEUR_MAX}
          {...register("subject")}
          error={errors.subject?.message}
          required
          fullWidth
        />

        <Textarea
          label="Message"
          placeholder="Écrivez votre message ici..."
          {...register("message")}
          error={errors.message?.message}
          required
          fullWidth
        />

        <div className="text-sm text-ink-soft">
          Vos données servent uniquement à répondre à votre message. En savoir
          plus dans notre{" "}
          <TextLink to={CHEMINS.confidentialite}>politique de confidentialité</TextLink>
          .
        </div>

        <BoutonEnvoi enCours={isSubmitting}>Envoyer le message</BoutonEnvoi>
      </SaisieVerrouillee>
    </form>
  );
};

export default FormContact;
