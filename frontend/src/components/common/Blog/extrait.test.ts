import { describe, expect, it } from "vitest";

import { sansMarqueCoupee } from "./extrait";

describe("sansMarqueCoupee", () => {
  it.each([
    ["un lien coupé dans son adresse", "Un [lien](https://exem", "Un lien"],
    ["un lien coupé dans son texte", "Un [lien", "Un lien"],
    ["un gras coupé", "Du **gras coup", "Du gras coup"],
    ["un gras dont la fermeture est à moitié écrite", "Du **gras*", "Du gras"],
    ["un code coupé", "Un `code coup", "Un code coup"],
    ["un gras après un code qui contient une étoile", "Du `a*b` et **gr", "Du `a*b` et gr"],
  ])("retire la marque ouverte de %s", (_cas, extrait, attendu) => {
    expect(sansMarqueCoupee(extrait)).toBe(attendu);
  });

  it("garde un bloc de code coupé, que le Markdown ferme de lui-même", () => {
    const extrait = "Voici :\n\n```js\nconst a = 1;";

    expect(sansMarqueCoupee(extrait)).toBe(extrait);
    expect(sansMarqueCoupee(`Un [lien\n\n\`\`\`js\nx`)).toBe("Un lien\n\n```js\nx");
  });

  it("laisse un extrait aux marques fermées tel quel", () => {
    const extrait = "Un [lien](https://exemple.fr), du **gras**, de l'*italique* et du `code`";

    expect(sansMarqueCoupee(extrait)).toBe(extrait);
  });
});
