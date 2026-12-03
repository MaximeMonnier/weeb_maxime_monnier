import { cx } from "../../../lib/cx";
import type { StatutArticle } from "../../../types/article";

type MentionBrouillonProps = {
  status: StatutArticle;
  className?: string;
};

export default function MentionBrouillon({ status, className }: MentionBrouillonProps) {
  if (status !== "draft") return null;
  return (
    <span
      className={cx(
        "inline-block px-2 py-0.5 rounded border border-line text-ink-soft text-xs",
        className,
      )}
    >
      Brouillon
    </span>
  );
}
