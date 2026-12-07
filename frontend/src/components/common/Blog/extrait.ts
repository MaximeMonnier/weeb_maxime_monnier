// Fin d'un lien coupé : `[texte`, `[texte]` ou `[texte](adresse` ; une image coupée laisse son `!`.
const LIEN_COUPE = /!?\[([^\]]*)(?:\](?:\([^)]*)?)?$/;

const occurrences = (texte: string, marque: string) =>
  texte.split(marque).length - 1;

function sansLaDerniere(texte: string, marque: string) {
  const debut = texte.lastIndexOf(marque);
  return texte.slice(0, debut) + texte.slice(debut + marque.length);
}

// La coupe de l'API peut laisser une marque ouverte : on la retire, le texte reste.
export function sansMarqueCoupee(extrait: string) {
  let texte = extrait.replace(LIEN_COUPE, "$1");
  // Gras avant italique : `**gras*` perd son `**` ouvert, puis le `*` resté seul.
  for (const marque of ["**", "*", "`"]) {
    if (occurrences(texte, marque) % 2 === 1) texte = sansLaDerniere(texte, marque);
  }
  return texte;
}
