import { Link } from "react-router-dom";
import { cx } from "../../../lib/cx";
import { LIEN_BLOG } from "../../../lib/navigation";
import type { Categorie } from "../../../types/article";

type PucesCategoriesProps = {
  categories: Categorie[];
  active?: string;
  className?: string;
};

export default function PucesCategories({
  categories,
  active,
  className,
}: PucesCategoriesProps) {
  if (categories.length === 0) return null;

  return (
    <ul className={cx("flex flex-wrap gap-2", className)}>
      {categories.map(({ name, slug }) => (
        <li key={slug}>
          <Link
            to={`${LIEN_BLOG.to}?category=${slug}`}
            aria-current={slug === active ? "true" : undefined}
            className={cx(
              "relative z-10 inline-block rounded-full bg-surface-hover px-3 py-1 text-xs",
              slug === active ? "text-accent font-semibold" : "text-ink-soft",
            )}
          >
            {name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
