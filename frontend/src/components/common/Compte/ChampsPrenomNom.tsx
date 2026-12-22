import { Input } from "../../ui/Input";
import type { ChampProps } from "../../ui/Input/Input";

// `prenom` et `nom` reçoivent chacun le retour de `champ(nom)`.
type ChampsPrenomNomProps = {
  prenom: ChampProps;
  nom: ChampProps;
};

export default function ChampsPrenomNom({ prenom, nom }: ChampsPrenomNomProps) {
  return (
    <div className="flex gap-4">
      <Input
        label="Prénom"
        type="text"
        autoComplete="given-name"
        placeholder="Jean"
        required
        fullWidth
        {...prenom}
      />
      <Input
        label="Nom"
        type="text"
        autoComplete="family-name"
        placeholder="Dupont"
        required
        fullWidth
        {...nom}
      />
    </div>
  );
}
