// Retire ce que l'API retire avant de chercher : sinon le blog se croirait en recherche
// (« Aucun article ne correspond à « » ») quand l'API rend toute la liste.
export const normaliserRecherche = (texte: string) =>
  texte.replaceAll("\0", "").trim();
