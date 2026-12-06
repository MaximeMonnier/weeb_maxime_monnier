import { Textarea } from "../../ui/Input";
import BoutonEnvoi from "../../ui/Button/BoutonEnvoi";
import TextLink from "../Navigation/TextLink";
import ErrorAlert from "../../ui/Alert/ErrorAlert";
import { apiFetch } from "../../../lib/api";
import { statutDe } from "../../../lib/apiErrors";
import { CHEMINS, LIEN_CONNEXION, etatDOrigine } from "../../../lib/navigation";
import {
  COMMENTAIRE_LONGUEUR_MAX,
  COMMENTAIRE_LONGUEUR_MIN,
  erreursDe,
  regleTexte,
} from "../../../lib/validationRules";
import { useForm } from "../../../hooks/useForm";
import type { FormErrors } from "../../../hooks/useForm";
import { useIsAuthenticated } from "../../../hooks/useIsAuthenticated";

type FormCommentaireProps = {
  articleId: number;
  onCree: () => void;
};

type FormData = { content: string };

const CHAMPS = ["content"] as const;

// Supprimé ou repassé en brouillon : l'API répond 404 aux deux, en anglais.
const ARTICLE_INDISPONIBLE = "Cet article n'est plus disponible.";

const VALEURS_INITIALES: FormData = { content: "" };

const reglesDeSaisie = (formData: FormData): FormErrors<FormData> =>
  erreursDe({
    content: regleTexte(
      formData.content,
      "Le commentaire",
      COMMENTAIRE_LONGUEUR_MAX,
      COMMENTAIRE_LONGUEUR_MIN,
    ),
  });

export default function FormCommentaire({ articleId, onCree }: FormCommentaireProps) {
  const isAuthenticated = useIsAuthenticated();
  const { formData, setFormData, errors, formError, isSubmitting, handleChange, submit } =
    useForm<FormData>(VALEURS_INITIALES);

  // Une session qui meurt retire les jetons avant la fin de l'envoi : tant que le champ a du
  // texte, le formulaire reste, sinon le lien de connexion ferait tout perdre.
  if (!isAuthenticated && formData.content === "") {
    return (
      <p className="mt-8">
        <TextLink
          to={LIEN_CONNEXION.to}
          state={etatDOrigine(CHEMINS.article(articleId))}
        >
          Connectez-vous pour commenter
        </TextLink>
      </p>
    );
  }

  const handleSubmit = (e: React.FormEvent) =>
    submit(e, {
      rules: reglesDeSaisie,
      fields: CHAMPS,
      // Le texte saisi se perd à la reconnexion : le dire avant, pas après.
      unauthorized:
        "Votre session a expiré. Copiez votre commentaire avant de vous reconnecter : il ne sera pas conservé.",
      translate: (refus, err) =>
        statutDe(err) === 404 ? { ...refus, formError: ARTICLE_INDISPONIBLE } : refus,
      send: async (values) => {
        await apiFetch(`/articles/${articleId}/comments/`, {
          method: "POST",
          body: JSON.stringify({ content: values.content }),
        });
        setFormData(VALEURS_INITIALES);
        onCree();
      },
    });

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-8">
      <ErrorAlert message={formError} />
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
        <Textarea
          label="Votre commentaire"
          name="content"
          value={formData.content}
          onChange={handleChange}
          error={errors.content}
          required
          fullWidth
        />
        <BoutonEnvoi enCours={isSubmitting}>Publier le commentaire</BoutonEnvoi>
      </fieldset>
    </form>
  );
}
