// Fin d'un lien coupé : `[texte`, `[texte]` ou `[texte](adresse` ; une image coupée laisse son `!`.
const LIEN_COUPE = /!?\[([^\]]*)(?:\](?:\([^)]*)?)?$/;

const occurrences = (texte: string, marque: string) =>
  texte.split(marque).length - 1;

// Les `*` d'un code fermé ne sont pas des marques : ils ne se comptent pas.
const sansLeCodeFerme = (texte: string) =>
  texte.replace(/`[^`]*`/g, (code) => "\0".repeat(code.length));

function sansLaDerniere(texte: string, marque: string) {
  const debut = sansLeCodeFerme(texte).lastIndexOf(marque);
  return texte.slice(0, debut) + texte.slice(debut + marque.length);
}

// La coupe de l'API peut laisser une marque ouverte : on la retire, le texte reste.
export function sansMarqueCoupee(extrait: string): string {
  // Un bloc de code ouvert est du Markdown valide, il se ferme à la fin du texte : on le garde tel quel.
  if (occurrences(extrait, "```") % 2 === 1) {
    const debut = extrait.lastIndexOf("```");
    return sansMarqueCoupee(extrait.slice(0, debut)) + extrait.slice(debut);
  }

  let texte = extrait.replace(LIEN_COUPE, "$1");
  // Gras avant italique : `**gras*` perd son `**` ouvert, puis le `*` resté seul.
  for (const marque of ["**", "*", "`"]) {
    if (occurrences(sansLeCodeFerme(texte), marque) % 2 === 1) {
      texte = sansLaDerniere(texte, marque);
    }
  }
  return texte;
}
