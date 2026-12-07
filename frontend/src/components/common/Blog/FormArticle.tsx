import { useImperativeHandle, useRef, useState } from "react";
import { Checkbox, Input, Textarea } from "../../ui/Input";
import BoutonEnvoi from "../../ui/Button/BoutonEnvoi";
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
import type {
  Article,
  Categorie,
  StatutArticle,
} from "../../../types/article";
import { ARTICLE_SUPPRIME } from "./messages";
import ChampCategories from "./ChampCategories";
import ChampCouverture from "./ChampCouverture";
import { regleImage, type ChoixDeCouverture } from "./couverture";

// Pas `FormData` : le nom masquerait celui du navigateur, qui porte l'image.
type Saisie = {
  title: string;
  content: string;
};

const CHAMPS = [
  "title",
  "content",
  "cover",
  "status",
  "category_slugs",
] as const;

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

// Sans liste, rien n'a pu être choisi : absent de l'envoi, `category_slugs` garde le classement en base.
// Avec elle, une catégorie disparue n'a plus de case : envoyée, l'API refuserait sans recours.
function slugsAEnvoyer(choisis: string[], categories: Categorie[]) {
  if (categories.length === 0) return undefined;
  return choisis.filter((choisi) => categories.some(({ slug }) => slug === choisi));
}

// Multipart seulement quand l'image change : le JSON ne la touche pas.
function corpsDeLEnvoi(
  values: Saisie,
  image: ChoixDeCouverture,
  status: StatutArticle,
  slugs: string[] | undefined,
): BodyInit {
  if (image === null) {
    return JSON.stringify({
      title: values.title,
      content: values.content,
      status,
      category_slugs: slugs,
    });
  }
  const corps = new FormData();
  corps.append("title", values.title);
  corps.append("content", values.content);
  corps.append("status", status);
  // Une seule entrée vide quand rien n'est coché : l'API vide alors les catégories.
  if (slugs?.length === 0) corps.append("category_slugs", "");
  for (const slug of slugs ?? []) corps.append("category_slugs", slug);
  // Vide : l'API reçoit None et retire l'image.
  corps.append("cover", image === "retiree" ? "" : image.fichier);
  return corps;
}

const BOUTON_BROUILLON = "Enregistrer le brouillon";

// Ce 401 suit un renouvellement échoué ; se reconnecter ferme la modale et perd le texte.
const LIBELLES = {
  creation: {
    bouton: "Publier l'article",
    unauthorized:
      "Vous devez être connecté pour publier, et votre session a peut-être expiré. Copiez votre texte avant de vous reconnecter : il ne sera pas conservé.",
  },
  edition: {
    bouton: "Enregistrer les modifications",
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
  // Reçues du parent : le blog les lit déjà pour sa barre, et `Modal` y garde le formulaire monté.
  categories: Categorie[];
  onCreated?: (article: Article) => void;
  onUpdated?: (article: Article) => void;
  ref?: React.Ref<PoigneeFormArticle>;
};

const FormArticle = ({
  article,
  categories,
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
  } = useForm<Saisie, "cover" | "status" | "category_slugs">(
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
  const [slugsChoisis, setSlugsChoisis] = useState(
    () => article?.categories.map(({ slug }) => slug) ?? [],
  );
  const champImage = useRef<HTMLInputElement>(null);

  function choisirImage(e: React.ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    setImage(fichier ? { fichier, apercu: URL.createObjectURL(fichier) } : null);
    markChanged("cover");
  }

  function viderImage() {
    setImage(article?.cover ? "retiree" : null);
    if (champImage.current) champImage.current.value = "";
    markChanged("cover");
  }

  // Le bouton « Retirer » disparaît avec l'aperçu : sans focus déplacé, il se perdrait.
  function retirerImage() {
    viderImage();
    champImage.current?.focus();
  }

  function choisirBrouillon(e: React.ChangeEvent<HTMLInputElement>) {
    setBrouillon(e.target.checked);
    markChanged("status");
  }

  function choisirCategorie(slug: string, cochee: boolean) {
    setSlugsChoisis((avant) =>
      cochee ? [...avant, slug] : avant.filter((choisi) => choisi !== slug),
    );
    markChanged("category_slugs");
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
          slugsAEnvoyer(slugsChoisis, categories),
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
        viderImage();
        setBrouillon(false);
        setSlugsChoisis([]);
        onCreated?.(cree);
      },
    });

  return (
    <form onSubmit={handleSubmit}>
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-6">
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
          label="Contenu de l'article"
          name="content"
          placeholder="Écrivez votre article ici..."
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

        <ChampCategories
          categories={categories}
          choisies={slugsChoisis}
          error={errors.category_slugs}
          onChoisir={choisirCategorie}
        />

        <Checkbox
          label="Enregistrer comme brouillon"
          name="status"
          checked={brouillon}
          onChange={choisirBrouillon}
          error={errors.status}
          helperText="Un brouillon n'est visible que par vous."
        />

        {/* Au-dessus du bouton : en haut du formulaire, le refus serait hors de vue dans la fenêtre. */}
        <div>
          <ErrorAlert message={formError} />
          <BoutonEnvoi enCours={isSubmitting}>
            {!article && brouillon ? BOUTON_BROUILLON : libelles.bouton}
          </BoutonEnvoi>
        </div>
      </fieldset>
    </form>
  );
};

export default FormArticle;
