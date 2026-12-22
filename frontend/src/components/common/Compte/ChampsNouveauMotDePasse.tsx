import { Input } from "../../ui/Input";
import type { ChampProps } from "../../ui/Input/Input";
import { AIDE_MOT_DE_PASSE } from "../../../lib/validationRules";

// `champ` et `confirmationChamp` reçoivent chacun le retour de `register` et `error`.
type ChampsNouveauMotDePasseProps = {
  label: string;
  confirmationLabel: string;
  champ: ChampProps;
  confirmationChamp: ChampProps;
};

// `new-password` sur les deux : le navigateur propose un mot de passe fort et ne remplit pas l'ancien.
export default function ChampsNouveauMotDePasse({
  label,
  confirmationLabel,
  champ,
  confirmationChamp,
}: ChampsNouveauMotDePasseProps) {
  return (
    <>
      <Input
        label={label}
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        helperText={AIDE_MOT_DE_PASSE}
        required
        fullWidth
        {...champ}
      />
      <Input
        label={confirmationLabel}
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        required
        fullWidth
        {...confirmationChamp}
      />
    </>
  );
}
