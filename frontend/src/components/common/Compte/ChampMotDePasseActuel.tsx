import type { ChangeEvent } from "react";
import { Input } from "../../ui/Input";

type ChampMotDePasseActuelProps = {
  name: "password" | "current_password";
  label?: string;
  value: string;
  error?: string;
  helperText?: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
};

export default function ChampMotDePasseActuel({
  name,
  label = "Mot de passe",
  value,
  error,
  helperText,
  onChange,
}: ChampMotDePasseActuelProps) {
  return (
    <Input
      label={label}
      name={name}
      type="password"
      autoComplete="current-password"
      placeholder="••••••••"
      value={value}
      onChange={onChange}
      helperText={helperText}
      error={error}
      required
      fullWidth
    />
  );
}
