import { useImperativeHandle, useRef, useState } from "react";
import { Checkbox, Input, Textarea } from "../../ui/Input";
import Button from "../../ui/Button/Button";
import { apiFetch } from "../../../lib/api";
import { statutDe, type FormApiErrors } from "../../../lib/apiErrors";
import {
  CONTENU_LONGUEUR_MAX,
  erreursDe,
  regleRequise,
  regleTexte,
} from "../../../lib/validationRules";
import { useForm } from "../../../hooks/useForm";
import type { FormErrors } from "../../../hooks/useForm";
import ErrorAlert from "../../ui/Alert/ErrorAlert";
import type { Article, StatutArticle } from "../../../types/article";
import { ARTICLE_SUPPRIME } from "./messages";
import ChampCouverture from "./ChampCouverture";
import { regleImage, type ChoixDeCouverture } from "./couverture";

// Pas `FormData` : le nom masquerait celui du navigateur, qui porte l'image.
type Saisie = {
  title: string;
  content: string;
};

const CHAMPS = ["title", "content", "cover", "status"] as const;

const AIDE_MARKDOWN =
  "Mise en forme Markdown : ## Titre de section · - élément de liste · **gras** · [texte du lien](https://…). Une ligne vide sépare deux paragraphes.";

const VALEURS_INITIALES: Saisie = {
  title: "",
  content: "",
};

const reglesDeSaisie = (
  formData: Saisie,
  image: ChoixDeCouverture,
): FormErrors<Saisie, "cover"> =>
  erreursDe({
    title: regleRequise(formData.title, "Le titre est requis"),
    content: regleTexte(formData.content, "Le contenu", CONTENU_LONGUEUR_MAX),
    cover: regleImage(image),
  });

// Multipart seulement quand l'image change : le JSON ne la touche pas.
function corpsDeLEnvoi(
  values: Saisie,
  image: ChoixDeCouverture,
  status: StatutArticle,
): BodyInit {
  if (image === null) {
    return JSON.stringify({
      title: values.title,
      content: values.content,
      status,
    });
  }
  const corps = new FormData();
  corps.append("title", values.title);
  corps.append("content", values.content);
  corps.append("status", status);
  // Vide : l'API reçoit None et retire l'image.
  corps.append("cover", image === "retiree" ? "" : image.fichier);
  return corps;
}

// Ce 401 suit un renouvellement échoué ; se reconnecter ferme la modale et perd le texte.
const LIBELLES = {
  creation: {
    bouton: "Publier l'article",
    envoi: "Publication...",
    unauthorized:
      "Vous devez être connecté pour publier, et votre session a peut-être expiré. Copiez votre texte avant de vous reconnecter : il ne sera pas conservé.",
  },
  edition: {
    bouton: "Enregistrer les modifications",
    envoi: "Enregistrement...",
    unauthorized:
      "Vous devez être connecté pour modifier cet article, et votre session a peut-être expiré. Copiez votre texte avant de vous reconnecter : il ne sera pas conservé.",
  },
};

function traduireRefusEdition(
  refus: FormApiErrors<(typeof CHAMPS)[number]>,
  err: unknown,
) {
  return statutDe(err) === 404
    ? { ...refus, formError: ARTICLE_SUPPRIME }
    : refus;
}

// Ce que le parent peut demander au formulaire sans le remonter : la saisie reste.
export type PoigneeFormArticle = {
  effacerLesErreurs: () => void;
  envoiEnCours: () => boolean;
};

type FormArticleProps = {
  article?: Article;
  onCreated?: (article: Article) => void;
  onUpdated?: (article: Article) => void;
  ref?: React.Ref<PoigneeFormArticle>;
};

const FormArticle = ({
  article,
  onCreated,
  onUpdated,
  ref,
}: FormArticleProps) => {
  const libelles = article ? LIBELLES.edition : LIBELLES.creation;
  const {
    formData,
    setFormData,
    errors,
    formError,
    isSubmitting,
    handleChange,
    submit,
    markChanged,
    clearErrors,
  } = useForm<Saisie, "cover" | "status">(
    article
      ? { title: article.title, content: article.content }
      : VALEURS_INITIALES,
  );
  useImperativeHandle(ref, () => ({
    effacerLesErreurs: clearErrors,
    envoiEnCours: () => isSubmitting,
  }));
  const [image, setImage] = useState<ChoixDeCouverture>(null);
  const [brouillon, setBrouillon] = useState(article?.status === "draft");
  const champImage = useRef<HTMLInputElement>(null);

  function choisirImage(e: React.ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    setImage(fichier ? { fichier, apercu: URL.createObjectURL(fichier) } : null);
    markChanged("cover");
  }

  function retirerImage() {
    setImage(article?.cover ? "retiree" : null);
    if (champImage.current) champImage.current.value = "";
    markChanged("cover");
  }

  function choisirBrouillon(e: React.ChangeEvent<HTMLInputElement>) {
    setBrouillon(e.target.checked);
    markChanged("status");
  }

  const handleSubmit = (e: React.FormEvent) =>
    submit(e, {
      rules: (values) => reglesDeSaisie(values, image),
      fields: CHAMPS,
      unauthorized: libelles.unauthorized,
      translate: article ? traduireRefusEdition : undefined,
      send: async (values) => {
        // L'auteur est posé par l'API (perform_create), jamais envoyé d'ici.
        const body = corpsDeLEnvoi(
          values,
          image,
          brouillon ? "draft" : "published",
        );
        if (article) {
          const enregistre = await apiFetch<Article>(`/articles/${article.id}/`, {
            method: "PATCH",
            body,
          });
          onUpdated?.(enregistre);
          return;
        }
        const cree = await apiFetch<Article>("/articles/", { method: "POST", body });
        setFormData(VALEURS_INITIALES);
        retirerImage();
        setBrouillon(false);
        onCreated?.(cree);
      },
    });

  return (
    <form onSubmit={handleSubmit}>
      <ErrorAlert message={formError} />

      <div className="space-y-6">
        <Input
          label="Titre de l'article"
          name="title"
          type="text"
          placeholder="Titre de votre article"
          value={formData.title}
          onChange={handleChange}
          error={errors.title}
          required
          fullWidth
        />
        <Textarea
          label="Description de votre article"
          name="content"
          placeholder="Écrivez votre description ici..."
          value={formData.content}
          onChange={handleChange}
          error={errors.content}
          helperText={AIDE_MARKDOWN}
          required
          fullWidth
        />

        <ChampCouverture
          ref={champImage}
          image={image}
          apercuDeLArticle={article?.cover ?? null}
          error={errors.cover}
          onChange={choisirImage}
          onRetirer={retirerImage}
        />

        <Checkbox
          label="Enregistrer comme brouillon"
          name="status"
          checked={brouillon}
          onChange={choisirBrouillon}
          error={errors.status}
          helperText="Un brouillon n'est visible que par vous."
        />

        <div className="flex justify-center">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={isSubmitting}
          >
            {isSubmitting ? libelles.envoi : libelles.bouton}
          </Button>
        </div>
      </div>
    </form>
  );
};

export default FormArticle;
