import { Link } from "react-router-dom";
import { cx } from "../../../lib/cx";
import { ETAT_FILTRE, LIEN_BLOG } from "../../../lib/navigation";
import { adresseAvecFiltres } from "../../../lib/recherche";
import type { Categorie } from "../../../types/article";

type PucesCategoriesProps = {
  categories: Categorie[];
  active?: string;
  // Barre de filtre du blog : « Toutes » en tête, et la recherche suit chaque lien.
  // Hors barre (carte, article), une puce lance un nouveau parcours, sans la recherche.
  barre?: { recherche: string };
  className?: string;
};

export default function PucesCategories({
  categories,
  active,
  barre,
  className,
}: PucesCategoriesProps) {
  if (categories.length === 0) return null;

  const recherche = barre?.recherche ?? "";
  const puces = [
    ...(barre
      ? [{ name: "Toutes", slug: "", to: adresseAvecFiltres(LIEN_BLOG.to, { q: recherche }) }]
      : []),
    ...categories.map(({ name, slug }) => ({
      name,
      slug,
      to: adresseAvecFiltres(LIEN_BLOG.to, { category: slug, q: recherche }),
    })),
  ];

  return (
    <ul className={cx("flex flex-wrap gap-2", className)}>
      {puces.map(({ name, slug, to }) => {
        const estActive = slug === active;
        return (
          <li key={slug}>
            <Link
              to={to}
              state={barre ? ETAT_FILTRE : undefined}
              aria-current={estActive ? "true" : undefined}
              className={cx(
                "relative z-10 inline-block rounded-full bg-surface-hover px-3 py-1 text-xs",
                estActive ? "text-accent font-semibold" : "text-ink-soft",
              )}
            >
              {name}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
