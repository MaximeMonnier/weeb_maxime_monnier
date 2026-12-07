import { statutDe, type FormApiErrors } from "../../../lib/apiErrors";
import {
  CONTENU_LONGUEUR_MAX,
  erreursDe,
  regleRequise,
  regleTexte,
} from "../../../lib/validationRules";
import type { FormErrors } from "../../../hooks/useForm";
import type { Categorie, StatutArticle } from "../../../types/article";
import { ARTICLE_SUPPRIME } from "./messages";
import { regleImage, type ChoixDeCouverture } from "./couverture";

// Pas `FormData` : le nom masquerait celui du navigateur, qui porte l'image.
export type Saisie = {
  title: string;
  content: string;
};

export const CHAMPS = [
  "title",
  "content",
  "cover",
  "status",
  "category_slugs",
] as const;

export const reglesDeSaisie = (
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
export function slugsAEnvoyer(choisis: string[], categories: Categorie[]) {
  if (categories.length === 0) return undefined;
  return choisis.filter((choisi) => categories.some(({ slug }) => slug === choisi));
}

// Multipart seulement quand l'image change : le JSON ne la touche pas.
export function corpsDeLEnvoi(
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

export function traduireRefusEdition(
  refus: FormApiErrors<(typeof CHAMPS)[number]>,
  err: unknown,
) {
  return statutDe(err) === 404
    ? { ...refus, formError: ARTICLE_SUPPRIME }
    : refus;
}
