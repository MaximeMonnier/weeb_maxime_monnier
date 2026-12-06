import type { ChangeEvent } from "react";
import Input from "./Input";

type ChampEmailProps = {
  value: string;
  error?: string;
  helperText?: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
};

export default function ChampEmail(props: ChampEmailProps) {
  return (
    <Input
      label="Adresse email"
      name="email"
      type="email"
      autoComplete="email"
      placeholder="jean.dupont@example.com"
      required
      fullWidth
      {...props}
    />
  );
}
