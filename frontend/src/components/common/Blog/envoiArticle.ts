import { z } from "zod";
import {
  CONTENU_LONGUEUR_MAX,
  TITRE_LONGUEUR_MAX,
  schemaTexte,
} from "../../../lib/validationRules";
import { STATUTS_ARTICLE, type ChoixDeCouverture } from "../../../types/article";
import { regleImage } from "./couverture";

export const CHAMPS = [
  "title",
  "content",
  "cover",
  "status",
  "category_slugs",
] as const;

export const schemaArticle = z.object({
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

// Absent de l'envoi, un champ reste tel quel en base : sans liste lue, le classement ne bouge pas.
export function champsModifies(
  valeurs: Saisie,
  initiales: Saisie,
): Partial<Saisie> {
  const comparable = (valeur: Saisie[keyof Saisie]) =>
    Array.isArray(valeur) ? [...valeur].sort().join() : valeur;
  return Object.fromEntries(
    CHAMPS.filter(
      (champ) => comparable(valeurs[champ]) !== comparable(initiales[champ]),
    ).map((champ) => [champ, valeurs[champ]]),
  );
}

// Multipart seulement quand l'image change : le JSON ne la touche pas.
export function corpsDeLEnvoi({ cover: image, ...champs }: Partial<Saisie>): BodyInit {
  if (!image) return JSON.stringify(champs);
  const corps = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) {
    // Une seule entrée vide quand rien n'est coché : l'API vide alors les catégories.
    const entrees = Array.isArray(valeur) ? valeur : [valeur];
    for (const entree of entrees.length ? entrees : [""]) corps.append(nom, entree);
  }
  // Vide : l'API reçoit None et retire l'image.
  corps.append("cover", image === "retiree" ? "" : image.fichier);
  return corps;
}
