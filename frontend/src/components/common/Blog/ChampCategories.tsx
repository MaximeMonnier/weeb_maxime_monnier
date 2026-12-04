import { useId } from "react";
import { Checkbox } from "../../ui/Input";
import type { Categorie } from "../../../types/article";

type ChampCategoriesProps = {
  categories: Categorie[];
  choisies: string[];
  error?: string;
  onChoisir: (slug: string, cochee: boolean) => void;
};

// Rien sans catégorie : la lecture a échoué ou la liste est vide, le choix est facultatif.
const ChampCategories = ({
  categories,
  choisies,
  error,
  onChoisir,
}: ChampCategoriesProps) => {
  const idErreur = `${useId()}-error`;
  if (categories.length === 0) return null;

  return (
    <fieldset aria-describedby={error ? idErreur : undefined}>
      <legend className="form-label">Catégories</legend>
      <div className="space-y-2">
        {categories.map(({ name, slug }) => (
          <Checkbox
            key={slug}
            label={name}
            name="category_slugs"
            value={slug}
            checked={choisies.includes(slug)}
            onChange={(e) => onChoisir(slug, e.target.checked)}
          />
        ))}
      </div>
      {error && (
        <p id={idErreur} className="form-error-message">
          {error}
        </p>
      )}
    </fieldset>
  );
};

export default ChampCategories;
