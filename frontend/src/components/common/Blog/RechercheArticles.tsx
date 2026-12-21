import { useState } from "react";
import Button from "../../ui/Button/Button";
import { Input } from "../../ui/Input";

type RechercheArticlesProps = {
  valeur: string;
  onRechercher: (terme: string) => void;
};

export default function RechercheArticles({
  valeur,
  onRechercher,
}: RechercheArticlesProps) {
  const [saisie, setSaisie] = useState(valeur);

  // Le champ suit l'adresse (retour arrière) sans être remonté : un `key` ferait perdre le focus.
  const [valeurVue, setValeurVue] = useState(valeur);
  if (valeur !== valeurVue) {
    setValeurVue(valeur);
    setSaisie(valeur);
  }

  return (
    <form
      role="search"
      className="flex items-end gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onRechercher(saisie);
      }}
    >
      <Input
        label="Rechercher un article"
        name="q"
        type="search"
        autoComplete="off"
        value={saisie}
        onChange={(e) => setSaisie(e.target.value)}
        fullWidth
      />
      <Button type="submit" variant="primary">
        Rechercher
      </Button>
    </form>
  );
}
