import { Input } from "../../ui/Input";
import type { ChampProps } from "../../ui/Input/Input";

type ChampMotDePasseActuelProps = ChampProps & {
  name: "password" | "current_password";
  label?: string;
};

export default function ChampMotDePasseActuel({
  name,
  label = "Mot de passe",
  ...props
}: ChampMotDePasseActuelProps) {
  return (
    <Input
      label={label}
      name={name}
      type="password"
      autoComplete="current-password"
      placeholder="••••••••"
      required
      fullWidth
      {...props}
    />
  );
}
