// `null` laisse l'image de l'article telle quelle, `"retiree"` l'efface.
export type ChoixDeCouverture = { fichier: File; apercu: string } | "retiree" | null;

// Limites de articles/couverture.py, qui juge aussi le contenu réel.
export const TAILLE_IMAGE_MAX = 5 * 1024 * 1024;
export const TYPES_IMAGE = ["image/jpeg", "image/png", "image/webp"];

export function regleImage(image: ChoixDeCouverture): string | undefined {
  if (image === null || image === "retiree") return undefined;
  if (image.fichier.size > TAILLE_IMAGE_MAX) {
    return `L'image dépasse ${TAILLE_IMAGE_MAX / (1024 * 1024)} Mo.`;
  }
  if (!TYPES_IMAGE.includes(image.fichier.type)) {
    return "Formats acceptés : JPEG, PNG et WebP.";
  }
  return undefined;
}
