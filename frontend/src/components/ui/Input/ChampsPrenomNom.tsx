import { NOM_LONGUEUR_MAX } from "../../../lib/validationRules";
import Input, { type ChampProps } from "./Input";

// `prenom` et `nom` reçoivent chacun le retour de `register` et `error`.
type ChampsPrenomNomProps = {
  prenom: ChampProps;
  nom: ChampProps;
};

export default function ChampsPrenomNom({ prenom, nom }: ChampsPrenomNomProps) {
  return (
    <div className="flex gap-4">
      <Input
        label="Prénom"
        name="first_name"
        type="text"
        autoComplete="given-name"
        placeholder="Jean"
        maxLength={NOM_LONGUEUR_MAX}
        required
        fullWidth
        {...prenom}
      />
      <Input
        label="Nom"
        name="last_name"
        type="text"
        autoComplete="family-name"
        placeholder="Dupont"
        maxLength={NOM_LONGUEUR_MAX}
        required
        fullWidth
        {...nom}
      />
    </div>
  );
}
