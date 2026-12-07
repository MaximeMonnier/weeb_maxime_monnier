import { describe, expect, it } from "vitest";

import { sansMarqueCoupee } from "./extrait";

describe("sansMarqueCoupee", () => {
  it.each([
    ["un lien coupé dans son adresse", "Un [lien](https://exem", "Un lien"],
    ["un lien coupé dans son texte", "Un [lien", "Un lien"],
    ["un gras coupé", "Du **gras coup", "Du gras coup"],
    ["un gras dont la fermeture est à moitié écrite", "Du **gras*", "Du gras"],
    ["un gras après un code qui contient une étoile", "Du `a*b` et **gr", "Du `a*b` et gr"],
    ["un gras avant un code qui contient des étoiles", "Un **gras et `a**b`", "Un gras et `a**b`"],
    ["un italique ouvert autour d'un gras fermé", "Un *ital et **gras** ded", "Un ital et **gras** ded"],
  ])("retire la marque ouverte de %s", (_cas, extrait, attendu) => {
    expect(sansMarqueCoupee(extrait)).toBe(attendu);
  });

  // Sans accent grave de fermeture, react-markdown lirait `a*b*c` comme de l'italique.
  it("referme un code coupé, sauf l'accent grave resté seul", () => {
    expect(sansMarqueCoupee("Un `code coup")).toBe("Un `code coup`");
    expect(sansMarqueCoupee("Un `")).toBe("Un ");
  });

  it("garde l'étoile d'un code coupé", () => {
    expect(sansMarqueCoupee("Calcul `2*3")).toBe("Calcul `2*3`");
  });

  it("garde le crochet d'un code fermé", () => {
    expect(sansMarqueCoupee("Du `a[i` et **gr")).toBe("Du `a[i` et gr");
  });

  it("garde une étoile entourée d'espaces", () => {
    expect(sansMarqueCoupee("Prix : 2 * 3 = 6 et **gr")).toBe("Prix : 2 * 3 = 6 et gr");
  });

  it("garde l'étoile de renvoi", () => {
    expect(sansMarqueCoupee("Prix* hors taxe, **gr")).toBe("Prix* hors taxe, gr");
    expect(sansMarqueCoupee("Prix*, hors taxe, **gr")).toBe("Prix*, hors taxe, gr");
    expect(sansMarqueCoupee("(prix*) et la suite")).toBe("(prix*) et la suite");
  });

  it("garde une ligne de séparation", () => {
    expect(sansMarqueCoupee("Haut\n***\nBas **gr")).toBe("Haut\n***\nBas gr");
  });

  it("garde une marque échappée", () => {
    expect(sansMarqueCoupee("2 \\* 3 et **gr")).toBe("2 \\* 3 et gr");
    expect(sansMarqueCoupee("Un \\[note et **gr")).toBe("Un \\[note et gr");
    expect(sansMarqueCoupee("Un accent \\` seul et **gr")).toBe("Un accent \\` seul et gr");
  });

  it("garde un bloc de code coupé, que le Markdown ferme de lui-même", () => {
    const extrait = "Voici :\n\n```js\nconst a = 1;";

    expect(sansMarqueCoupee(extrait)).toBe(extrait);
    // Le crochet est celui de l'auteur : la coupe est tombée dans le bloc, rien d'autre n'est ouvert.
    expect(sansMarqueCoupee("Un [lien\n\n```js\nx")).toBe("Un [lien\n\n```js\nx");
  });

  it("laisse un extrait aux marques fermées tel quel", () => {
    const extrait = "Un [lien](https://exemple.fr), du **gras**, de l'*italique* et du `code`";

    expect(sansMarqueCoupee(extrait)).toBe(extrait);
  });
});
