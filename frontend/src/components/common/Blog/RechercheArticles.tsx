import { useState } from "react";
import Button from "../../ui/Button/Button";
import { Input } from "../../ui/Input";

type RechercheArticlesProps = {
  valeur: string;
  onRechercher: (terme: string) => void;
};

// La saisie part de `valeur` au montage : la page remonte le champ (`key`) quand l'adresse change.
export default function RechercheArticles({
  valeur,
  onRechercher,
}: RechercheArticlesProps) {
  const [saisie, setSaisie] = useState(valeur);

  return (
    <form
      role="search"
      className="flex items-end gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onRechercher(saisie.trim());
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
