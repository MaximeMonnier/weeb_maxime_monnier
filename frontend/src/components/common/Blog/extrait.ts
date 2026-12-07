// Fin d'un lien coupé : `[texte`, `[texte]` ou `[texte](adresse` ; une image coupée laisse son `!`.
const LIEN_COUPE = /!?\[([^\]]*)(?:\](?:\([^)]*)?)?$/;

// Ce que Markdown ne lit pas comme une marque : étoile échappée, code fermé, étoile entourée d'espaces.
const LITTERAL = /\\[*[]|`[^`]*`|(?<!\S)\*+(?=\s)/g;

const PLACE_RESERVEE = "\0";

const occurrences = (texte: string, marque: string) =>
  texte.split(marque).length - 1;

// Sans son accent grave de fin, `a*b*c` serait lu comme de l'italique : le code coupé se referme.
function avecLeCodeFerme(texte: string) {
  if (occurrences(texte, "`") % 2 === 0) return texte;
  return texte.endsWith("`") ? texte.slice(0, -1) : texte + "`";
}

// Une étoile ouvre si un blanc ne la suit pas, ferme si un blanc ne la précède pas : celles restées ouvertes partent.
function sansEtoileOuverte(texte: string) {
  const ouvertes: { marque: string; index: number }[] = [];

  for (const etoile of texte.matchAll(/\*\*?/g)) {
    const marque = etoile[0];
    const index = etoile.index;
    const suiviDunBlanc = /\s/.test(texte[index + marque.length] ?? "");
    const precedeDunBlanc = !/\S/.test(texte[index - 1] ?? "");
    const derniereOuverte = ouvertes.map((o) => o.marque).lastIndexOf(marque);

    if (derniereOuverte !== -1 && !precedeDunBlanc) {
      ouvertes.splice(derniereOuverte, 1);
    } else if (!suiviDunBlanc) {
      ouvertes.push({ marque, index });
    }
  }

  let resultat = texte;
  for (const { marque, index } of ouvertes.reverse()) {
    resultat = resultat.slice(0, index) + resultat.slice(index + marque.length);
  }
  return resultat;
}

// La coupe de l'API peut laisser une marque ouverte : on la retire, le texte reste.
export function sansMarqueCoupee(extrait: string) {
  // Coupé dans un bloc de code, qui reste du Markdown valide : rien d'autre n'est ouvert, on garde tout.
  if (occurrences(extrait, "```") % 2 === 1) return extrait;

  // Les littéraux sortent du texte pendant le nettoyage, puis reprennent leur place dans l'ordre.
  const litteraux: string[] = [];
  const texte = avecLeCodeFerme(extrait).replace(LITTERAL, (litteral) => {
    litteraux.push(litteral);
    return PLACE_RESERVEE;
  });

  const nettoye = sansEtoileOuverte(texte.replace(LIEN_COUPE, "$1"));
  return nettoye.replaceAll(PLACE_RESERVEE, () => litteraux.shift() ?? "");
}
