import { cx } from "../../../lib/cx";

type EncadreProps = {
  className?: string;
  children: React.ReactNode;
};

export default function Encadre({ className, children }: EncadreProps) {
  return (
    <div className={cx("bg-surface-alt border border-line rounded-lg p-6", className)}>
      {children}
    </div>
  );
}
