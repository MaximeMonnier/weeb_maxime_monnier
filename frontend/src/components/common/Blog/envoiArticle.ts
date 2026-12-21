import { z } from "zod";
import {
  CONTENU_LONGUEUR_MAX,
  TITRE_LONGUEUR_MAX,
  schemaTexte,
} from "../../../lib/validationRules";
import {
  STATUTS_ARTICLE,
  type Categorie,
  type ChoixDeCouverture,
} from "../../../types/article";
import { regleImage } from "./couverture";

export const CHAMPS = [
  "title",
  "content",
  "cover",
  "status",
  "category_slugs",
] as const;

export const schemaArticle = z.object({
  // Minimum de 1 : le vide est refusé comme requis, jamais par ce minimum.
  title: schemaTexte("Le titre", TITRE_LONGUEUR_MAX, 1),
  content: schemaTexte("Le contenu", CONTENU_LONGUEUR_MAX),
  cover: z.custom<ChoixDeCouverture>().superRefine((image, ctx) => {
    const message = regleImage(image);
    if (message) ctx.addIssue({ code: "custom", message });
  }),
  status: z.enum(STATUTS_ARTICLE),
  category_slugs: z.array(z.string()),
});

// Pas `FormData` : le nom masquerait celui du navigateur, qui porte l'image.
export type Saisie = z.infer<typeof schemaArticle>;

// Sans liste, rien n'a pu être choisi : absent de l'envoi, `category_slugs` garde le classement en base.
// Avec elle, une catégorie disparue n'a plus de case : envoyée, l'API refuserait sans recours.
export function slugsAEnvoyer(choisis: string[], categories: Categorie[]) {
  if (categories.length === 0) return undefined;
  return choisis.filter((choisi) => categories.some(({ slug }) => slug === choisi));
}

// Multipart seulement quand l'image change : le JSON ne la touche pas.
export function corpsDeLEnvoi(
  values: Saisie,
  slugs: string[] | undefined,
): BodyInit {
  const { cover: image, status } = values;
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
