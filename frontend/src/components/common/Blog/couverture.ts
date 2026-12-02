// `null` laisse l'image de l'article telle quelle, `"retiree"` l'efface.
export type ChoixDeCouverture = { fichier: File; apercu: string } | "retiree" | null;

// Limites de articles/couverture.py, qui juge aussi le contenu réel.
export const TAILLE_IMAGE_MAX = 5 * 1024 * 1024;
export const TYPES_IMAGE = ["image/jpeg", "image/png", "image/webp"] as const;

const NOMS_DES_FORMATS: Record<(typeof TYPES_IMAGE)[number], string> = {
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/webp": "WebP",
};

const TAILLE_EN_MO = TAILLE_IMAGE_MAX / (1024 * 1024);

function formatsAcceptes(liaison: "et" | "ou"): string {
  const noms = TYPES_IMAGE.map((type) => NOMS_DES_FORMATS[type]);
  return `${noms.slice(0, -1).join(", ")} ${liaison} ${noms[noms.length - 1]}`;
}

export const TEXTE_AIDE_COUVERTURE = `${formatsAcceptes("ou")}, ${TAILLE_EN_MO} Mo au plus.`;

export function regleImage(image: ChoixDeCouverture): string | undefined {
  if (image === null || image === "retiree") return undefined;
  if (image.fichier.size > TAILLE_IMAGE_MAX) {
    return `L'image dépasse ${TAILLE_EN_MO} Mo.`;
  }
  if (!TYPES_IMAGE.some((type) => type === image.fichier.type)) {
    return `Formats acceptés : ${formatsAcceptes("et")}.`;
  }
  return undefined;
}
