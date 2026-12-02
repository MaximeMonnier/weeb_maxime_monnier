import { cx } from "../../../lib/cx";
import { classesAlignement, type Alignement } from "./alignement";

type SectionTitleSize = "md" | "lg";

type SectionTitleProps = {
  line1: React.ReactNode;
  line2?: React.ReactNode;
  align?: Alignement;
  size?: SectionTitleSize;
};

const sizeClasses: Record<SectionTitleSize, string> = {
  md: "text-4xl",
  lg: "text-5xl",
};

export default function SectionTitle({
  line1,
  line2,
  align = "center",
  size = "md",
}: SectionTitleProps) {
  return (
    <h2
      className={cx(
        "text-ink font-bold tracking-tight leading-[1.1]",
        sizeClasses[size],
        classesAlignement[align],
      )}
    >
      <span className="block">{line1}</span>
      {line2 ? <span className="mt-2 block">{line2}</span> : null}
    </h2>
  );
}
