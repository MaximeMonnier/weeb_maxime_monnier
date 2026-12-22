import { z } from "zod";
import { SaisieVerrouillee, Textarea } from "../../ui/Input";
import BoutonEnvoi from "../../ui/Button/BoutonEnvoi";
import TextLink from "../Navigation/TextLink";
import Alert from "../../ui/Alert/Alert";
import { apiFetch } from "../../../lib/api";
import { sessionPerdue } from "../../../lib/apiErrors";
import { CHEMINS, LIEN_CONNEXION, etatDOrigine } from "../../../lib/navigation";
import { oublierSiIntrouvable } from "../../../lib/queryClient";
import {
  COMMENTAIRE_LONGUEUR_MAX,
  COMMENTAIRE_LONGUEUR_MIN,
  schemaTexte,
} from "../../../lib/validationRules";
import { useFormulaire } from "../../../hooks/useFormulaire";
import { useIsAuthenticated } from "../../../hooks/useIsAuthenticated";
import type { Commentaire } from "../../../types/commentaire";

type FormCommentaireProps = {
  articleId: number;
  onCree: (commentaire: Commentaire) => void;
};

const schema = z.object({
  content: schemaTexte("Le commentaire", COMMENTAIRE_LONGUEUR_MAX, COMMENTAIRE_LONGUEUR_MIN),
});

type FormData = z.infer<typeof schema>;

const CHAMPS = ["content"] as const;

const COMMENTAIRE_PUBLIE = "Votre commentaire est publié.";

const VALEURS_INITIALES: FormData = { content: "" };

export default function FormCommentaire({ articleId, onCree }: FormCommentaireProps) {
  const isAuthenticated = useIsAuthenticated();
  const { champ, formError, confirmation, isSubmitting, valeurs, envoyer } =
    useFormulaire({ schema, valeursInitiales: VALEURS_INITIALES, champs: CHAMPS });

  // Une session qui meurt retire les jetons avant la fin de l'envoi : tant que le champ a du
  // texte, le formulaire reste, sinon le lien de connexion ferait tout perdre.
  if (!isAuthenticated && valeurs.content === "") {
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

  const send = async (values: FormData) => {
    const commentaire = await apiFetch<Commentaire>(
      `/articles/${articleId}/comments/`,
      { method: "POST", body: JSON.stringify({ content: values.content }) },
    ).catch((erreur) => {
      oublierSiIntrouvable(erreur);
      throw erreur;
    });
    onCree(commentaire);
  };

  return (
    <form
      onSubmit={envoyer(send, {
        unauthorized: `Votre session a expiré. ${sessionPerdue("commentaire")}`,
        notFound: "article",
        succes: COMMENTAIRE_PUBLIE,
      })}
      noValidate
      className="mt-8"
    >
      <Alert ton="erreur" message={formError} />
      <Alert ton="succes" message={confirmation} />
      <SaisieVerrouillee enCours={isSubmitting} className="space-y-4">
        <Textarea
          label="Votre commentaire"
          {...champ("content")}
          required
          fullWidth
        />
        <BoutonEnvoi enCours={isSubmitting}>Publier le commentaire</BoutonEnvoi>
      </SaisieVerrouillee>
    </form>
  );
}
