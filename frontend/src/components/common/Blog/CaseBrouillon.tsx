import { Checkbox } from "../../ui/Input";
import type { StatutArticle } from "../../../types/article";

type CaseBrouillonProps = {
  ref: React.Ref<HTMLInputElement>;
  statut: StatutArticle;
  error?: string;
  onChange: (statut: StatutArticle) => void;
};

export default function CaseBrouillon({
  ref,
  statut,
  error,
  onChange,
}: CaseBrouillonProps) {
  return (
    <Checkbox
      ref={ref}
      label="Enregistrer comme brouillon"
      name="status"
      checked={statut === "draft"}
      onChange={(e) => onChange(e.target.checked ? "draft" : "published")}
      error={error}
      helperText="Un brouillon n'est visible que par vous."
    />
  );
}
