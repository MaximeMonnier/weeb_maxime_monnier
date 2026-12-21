import Input, { type ChampProps } from "./Input";

export default function ChampEmail(props: ChampProps) {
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
