import { useImperativeHandle, useState } from "react";
import { Checkbox, Input, Textarea } from "../../ui/Input";
import BoutonEnvoi from "../../ui/Button/BoutonEnvoi";
import SaisieVerrouillee from "../../ui/Button/SaisieVerrouillee";
import { apiFetch } from "../../../lib/api";
import { oublierLesListes } from "../../../lib/memoireDesListes";
import { useForm } from "../../../hooks/useForm";
import { useCouverture } from "../../../hooks/useCouverture";
import ErrorAlert from "../../ui/Alert/ErrorAlert";
import type { Article, Categorie } from "../../../types/article";
import ChampCategories from "./ChampCategories";
import ChampCouverture from "./ChampCouverture";
import {
  CHAMPS,
  corpsDeLEnvoi,
  reglesDeSaisie,
  slugsAEnvoyer,
  traduireRefusEdition,
  type Saisie,
} from "./envoiArticle";

const AIDE_MARKDOWN =
  "Mise en forme Markdown : ## Titre de section · - élément de liste · **gras** · [texte du lien](https://…). Une ligne vide sépare deux paragraphes.";

const VALEURS_INITIALES: Saisie = {
  title: "",
  content: "",
};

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
  const { image, apercu, champ, choisir, retirer, vider } = useCouverture(
    article?.cover,
    () => markChanged("cover"),
  );
  const [brouillon, setBrouillon] = useState(article?.status === "draft");
  const [slugsChoisis, setSlugsChoisis] = useState(
    () => article?.categories.map(({ slug }) => slug) ?? [],
  );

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
          oublierLesListes();
          onUpdated?.(enregistre);
          return;
        }
        const cree = await apiFetch<Article>("/articles/", { method: "POST", body });
        oublierLesListes();
        setFormData(VALEURS_INITIALES);
        vider();
        setBrouillon(false);
        setSlugsChoisis([]);
        onCreated?.(cree);
      },
    });

  return (
    <form onSubmit={handleSubmit}>
      <SaisieVerrouillee enCours={isSubmitting}>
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
          ref={champ}
          apercu={apercu}
          error={errors.cover}
          onChange={choisir}
          onRetirer={retirer}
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
      </SaisieVerrouillee>
    </form>
  );
};

export default FormArticle;
