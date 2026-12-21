import type { ChangeEvent } from "react";
import { Input } from "../../ui/Input";
import type { ChampProps } from "../../ui/Input/Input";
import { AIDE_MOT_DE_PASSE } from "../../../lib/validationRules";

// `champ` et `confirmationChamp` reçoivent chacun le retour de `register` et `error` ; les props
// à plat restent pour les formulaires pas encore migrés.
type ChampsNouveauMotDePasseProps = {
  name: "password" | "new_password";
  label: string;
  confirmationLabel: string;
  champ?: ChampProps;
  confirmationChamp?: ChampProps;
  value?: string;
  confirmation?: string;
  error?: string;
  confirmationError?: string;
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
};

// `new-password` sur les deux : le navigateur propose un mot de passe fort et ne remplit pas l'ancien.
export default function ChampsNouveauMotDePasse({
  name,
  label,
  confirmationLabel,
  champ,
  confirmationChamp,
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
        {...champ}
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
        {...confirmationChamp}
      />
    </>
  );
}
