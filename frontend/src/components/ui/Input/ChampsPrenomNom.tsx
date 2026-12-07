import type { ChangeEvent } from "react";
import Input from "./Input";

type ChampsPrenomNomProps = {
  firstName: string;
  lastName: string;
  firstNameError?: string;
  lastNameError?: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
};

export default function ChampsPrenomNom({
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
        value={firstName}
        onChange={onChange}
        error={firstNameError}
        required
        fullWidth
      />
      <Input
        label="Nom"
        name="last_name"
        type="text"
        autoComplete="family-name"
        placeholder="Dupont"
        value={lastName}
        onChange={onChange}
        error={lastNameError}
        required
        fullWidth
      />
    </div>
  );
}
