import { cx } from "../../../lib/cx";

type MentionBrouillonProps = {
  className?: string;
};

export default function MentionBrouillon({ className }: MentionBrouillonProps) {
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
