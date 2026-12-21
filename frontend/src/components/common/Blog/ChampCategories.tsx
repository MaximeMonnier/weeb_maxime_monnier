import { useId } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Checkbox } from "../../ui/Input";
import type { Categorie } from "../../../types/article";

type ChampCategoriesProps = {
  categories: Categorie[];
  enregistrement: UseFormRegisterReturn<"category_slugs">;
  error?: string;
};

// Rien sans catégorie : la lecture a échoué ou la liste est vide, le choix est facultatif.
const ChampCategories = ({
  categories,
  enregistrement,
  error,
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
            {...enregistrement}
            value={slug}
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
