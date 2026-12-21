import type { ChangeEvent } from "react";
import { NOM_LONGUEUR_MAX } from "../../../lib/validationRules";
import Input, { type ChampProps } from "./Input";

// `prenom` et `nom` reçoivent chacun le retour de `register` et `error` ; les props à plat
// restent pour les formulaires pas encore migrés.
type ChampsPrenomNomProps = {
  prenom?: ChampProps;
  nom?: ChampProps;
  firstName?: string;
  lastName?: string;
  firstNameError?: string;
  lastNameError?: string;
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
};

export default function ChampsPrenomNom({
  prenom,
  nom,
  firstName,
  lastName,
  firstNameError,
  lastNameError,
  onChange,
}: ChampsPrenomNomProps) {
  return (
    <div className="flex gap-4">
      <Input
        label="Prénom"
        name="first_name"
        type="text"
        autoComplete="given-name"
        placeholder="Jean"
        maxLength={NOM_LONGUEUR_MAX}
        value={firstName}
        onChange={onChange}
        error={firstNameError}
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
        value={lastName}
        onChange={onChange}
        error={lastNameError}
        required
        fullWidth
        {...nom}
      />
    </div>
  );
}
