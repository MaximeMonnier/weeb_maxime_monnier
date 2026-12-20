import { cx } from "../../../lib/cx";

type SaisieVerrouilleeProps = {
  enCours: boolean;
  className?: string;
  children: React.ReactNode;
};

export default function SaisieVerrouillee({
  enCours,
  className = "space-y-6",
  children,
}: SaisieVerrouilleeProps) {
  return (
    <fieldset disabled={enCours} className={cx("min-w-0", className)}>
      {children}
    </fieldset>
  );
}
