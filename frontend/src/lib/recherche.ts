// Retire ce que l'API retire avant de chercher : sinon le blog se croirait en recherche
// (« Aucun article ne correspond à « » ») quand l'API rend toute la liste.
export const normaliserRecherche = (texte: string) =>
  texte.replaceAll("\0", "").trim();

// Les filtres vides s'écartent : l'adresse nue reste celle de la liste complète.
export const adresseAvecFiltres = (
  base: string,
  filtres: Record<string, string>,
) => {
  const poses = Object.entries(filtres).filter(([, valeur]) => valeur);
  return poses.length ? `${base}?${new URLSearchParams(poses)}` : base;
};
