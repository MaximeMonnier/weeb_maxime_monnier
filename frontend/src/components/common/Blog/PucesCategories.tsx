import { Link } from "react-router-dom";
import { cx } from "../../../lib/cx";
import { LIEN_BLOG } from "../../../lib/navigation";
import type { Categorie } from "../../../types/article";

type PucesCategoriesProps = {
  categories: Categorie[];
  active?: string;
  // Barre de filtre du blog : « Toutes » en tête, et la recherche suit chaque lien.
  barre?: { recherche: string };
  className?: string;
};

const adresseDuBlog = (params: Record<string, string>) => {
  const filtres = new URLSearchParams(
    Object.entries(params).filter(([, valeur]) => valeur),
  ).toString();
  return filtres ? `${LIEN_BLOG.to}?${filtres}` : LIEN_BLOG.to;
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
      ? [{ name: "Toutes", slug: "", to: adresseDuBlog({ q: recherche }) }]
      : []),
    ...categories.map(({ name, slug }) => ({
      name,
      slug,
      to: adresseDuBlog({ category: slug, q: recherche }),
    })),
  ];

  return (
    <ul className={cx("flex flex-wrap gap-2", className)}>
      {puces.map(({ name, slug, to }) => {
        const estActive = active !== undefined && slug === active;
        return (
          <li key={slug}>
            <Link
              to={to}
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
