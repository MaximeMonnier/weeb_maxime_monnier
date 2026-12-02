import type { ChangeEvent } from "react";
import { Input } from "../../ui/Input";
import { AIDE_MOT_DE_PASSE } from "../../../lib/validationRules";

type ChampsNouveauMotDePasseProps = {
  name: "password" | "new_password";
  label: string;
  confirmationLabel: string;
  value: string;
  confirmation: string;
  error?: string;
  confirmationError?: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
};

// `new-password` sur les deux : le navigateur propose un mot de passe fort et ne remplit pas l'ancien.
export default function ChampsNouveauMotDePasse({
  name,
  label,
  confirmationLabel,
  value,
  confirmation,
  error,
  confirmationError,
  onChange,
}: ChampsNouveauMotDePasseProps) {
  return (
    <>
      <Input
        label={label}
        name={name}
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        value={value}
        onChange={onChange}
        helperText={AIDE_MOT_DE_PASSE}
        error={error}
        required
        fullWidth
      />
      <Input
        label={confirmationLabel}
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        value={confirmation}
        onChange={onChange}
        error={confirmationError}
        required
        fullWidth
      />
    </>
  );
}
