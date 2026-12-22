// La borne de l'API (`LONGUEUR_RECHERCHE_MAX`, articles/views.py).
export const RECHERCHE_LONGUEUR_MAX = 200;

// Retire et coupe ce que l'API retire et coupe : sinon le blog annoncerait un terme qu'elle n'a pas cherché.
export const normaliserRecherche = (texte: string) =>
  // `Array.from` compte en caractères, comme Python : un emoji vaut un et n'est pas tranché.
  Array.from(texte.replaceAll("\0", "").trim())
    .slice(0, RECHERCHE_LONGUEUR_MAX)
    .join("")
    .trim();

// Les filtres vides s'écartent : l'adresse nue reste celle de la liste complète.
export const adresseAvecFiltres = (
  base: string,
  filtres: Record<string, string>,
) => {
  const poses = Object.entries(filtres).filter(([, valeur]) => valeur);
  return poses.length ? `${base}?${new URLSearchParams(poses)}` : base;
};
