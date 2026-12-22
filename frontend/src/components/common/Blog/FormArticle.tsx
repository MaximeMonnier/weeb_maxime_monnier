import { useImperativeHandle, useRef } from "react";
import { Checkbox, Input, SaisieVerrouillee, Textarea } from "../../ui/Input";
import BoutonEnvoi from "../../ui/Button/BoutonEnvoi";
import { apiFetch } from "../../../lib/api";
import { sessionPerdue } from "../../../lib/apiErrors";
import { invaliderLesListes } from "../../../lib/queryClient";
import { TITRE_LONGUEUR_MAX } from "../../../lib/validationRules";
import { useFormulaire } from "../../../hooks/useFormulaire";
import Alert from "../../ui/Alert/Alert";
import type { Article, Categorie } from "../../../types/article";
import ChampCategories from "./ChampCategories";
import ChampCouverture from "./ChampCouverture";
import { useAncre } from "./useAncre";
import { useCouverture } from "./useCouverture";
import {
  CHAMPS,
  corpsDeLEnvoi,
  schemaArticle,
  slugsAEnvoyer,
  type Saisie,
} from "./envoiArticle";

const AIDE_MARKDOWN =
  "Mise en forme Markdown : ## Titre de section · - élément de liste · **gras** · [texte du lien](https://…). Une ligne vide sépare deux paragraphes.";

const valeursDe = (article?: Article): Saisie => ({
  title: article?.title ?? "",
  content: article?.content ?? "",
  cover: null,
  status: article?.status ?? "published",
  category_slugs: article?.categories.map(({ slug }) => slug) ?? [],
});

const BOUTON_BROUILLON = "Enregistrer le brouillon";

// Ce 401 suit un renouvellement échoué : le texte reste à l'écran, mais se reconnecter dans cet onglet quitte la page.
const LIBELLES = {
  creation: {
    bouton: "Publier l'article",
    unauthorized:
      `Vous devez être connecté pour publier, et votre session a peut-être expiré. ${sessionPerdue("texte")}`,
  },
  edition: {
    bouton: "Enregistrer les modifications",
    unauthorized:
      `Vous devez être connecté pour modifier cet article, et votre session a peut-être expiré. ${sessionPerdue("texte")}`,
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
  // Une fenêtre fermée de force laisse son envoi courir : la rouverte reste verrouillée jusqu'à sa fin.
  surEnvoi?: (enCours: boolean) => void;
  verrouille?: boolean;
};

export type LiaisonFormArticle = Pick<FormArticleProps, "ref" | "surEnvoi" | "verrouille">;

const FormArticle = ({
  article,
  categories,
  onCreated,
  onUpdated,
  ref,
  surEnvoi,
  verrouille = false,
}: FormArticleProps) => {
  const libelles = article ? LIBELLES.edition : LIBELLES.creation;
  const {
    register,
    errors,
    formError,
    isSubmitting,
    valeurs,
    setValue,
    clearErrors,
    reset,
    envoyer,
  } = useFormulaire<Saisie>({
    schema: schemaArticle,
    valeursInitiales: valeursDe(article),
    champs: CHAMPS,
  });
  useImperativeHandle(ref, () => ({
    effacerLesErreurs: () => clearErrors(),
    envoiEnCours: () => isSubmitting,
  }));
  const { apercu, champ, choisir, retirer, vider } = useCouverture(
    article?.cover,
    valeurs.cover,
    (choix) => setValue("cover", choix, { shouldDirty: true }),
  );
  const caseBrouillon = useRef<HTMLInputElement>(null);
  const refCouverture = useAncre(champ, register("cover"));
  const refBrouillon = useAncre(caseBrouillon, register("status"));
  const brouillon = valeurs.status === "draft";

  const send = async (values: Saisie) => {
    // L'auteur est posé par l'API (perform_create), jamais envoyé d'ici.
    const body = corpsDeLEnvoi(
      values,
      slugsAEnvoyer(values.category_slugs, categories),
    );
    if (article) {
      const enregistre = await apiFetch<Article>(`/articles/${article.id}/`, {
        method: "PATCH",
        body,
      });
      invaliderLesListes();
      onUpdated?.(enregistre);
      return;
    }
    const cree = await apiFetch<Article>("/articles/", { method: "POST", body });
    invaliderLesListes();
    vider();
    reset(valeursDe());
    onCreated?.(cree);
  };

  return (
    <form
      onSubmit={envoyer(send, {
        unauthorized: libelles.unauthorized,
        notFound: article ? "article" : undefined,
        surEnvoi,
      })}
      noValidate
    >
      <SaisieVerrouillee enCours={isSubmitting || verrouille}>
        <Input
          label="Titre de l'article"
          type="text"
          placeholder="Titre de votre article"
          maxLength={TITRE_LONGUEUR_MAX}
          {...register("title")}
          error={errors.title?.message}
          required
          fullWidth
        />
        <Textarea
          label="Contenu de l'article"
          placeholder="Écrivez votre article ici..."
          {...register("content")}
          error={errors.content?.message}
          helperText={AIDE_MARKDOWN}
          required
          fullWidth
        />

        <ChampCouverture
          ref={refCouverture}
          apercu={apercu}
          error={errors.cover?.message}
          onChange={choisir}
          onRetirer={retirer}
        />

        <ChampCategories
          categories={categories}
          enregistrement={register("category_slugs")}
          error={errors.category_slugs?.message}
        />

        <Checkbox
          ref={refBrouillon}
          label="Enregistrer comme brouillon"
          name="status"
          checked={brouillon}
          onChange={(e) =>
            setValue("status", e.target.checked ? "draft" : "published", {
              shouldDirty: true,
            })
          }
          error={errors.status?.message}
          helperText="Un brouillon n'est visible que par vous."
        />

        {/* Au-dessus du bouton : en haut du formulaire, le refus serait hors de vue dans la fenêtre. */}
        <div>
          <Alert ton="erreur" message={formError} />
          <BoutonEnvoi enCours={isSubmitting}>
            {!article && brouillon ? BOUTON_BROUILLON : libelles.bouton}
          </BoutonEnvoi>
        </div>
      </SaisieVerrouillee>
    </form>
  );
};

export default FormArticle;
