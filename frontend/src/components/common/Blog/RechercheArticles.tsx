import { useForm } from "../../../hooks/useForm";
import Button from "../../ui/Button/Button";
import { Input } from "../../ui/Input";

type RechercheArticlesProps = {
  valeur: string;
  onRechercher: (terme: string) => void;
};

// La saisie part de `valeur` au montage : la page remonte le champ (`key`) quand l'adresse change.
export default function RechercheArticles({
  valeur,
  onRechercher,
}: RechercheArticlesProps) {
  const { formData, handleChange, submit } = useForm({ q: valeur });

  return (
    <form
      role="search"
      className="flex items-end gap-4"
      onSubmit={(e) =>
        submit(e, {
          fields: ["q"],
          send: async ({ q }) => onRechercher(q.trim()),
        })
      }
    >
      <Input
        label="Rechercher un article"
        name="q"
        type="search"
        autoComplete="off"
        value={formData.q}
        onChange={handleChange}
        fullWidth
      />
      <Button type="submit" variant="primary">
        Rechercher
      </Button>
    </form>
  );
}
