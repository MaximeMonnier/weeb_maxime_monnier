import { cx } from "../../../lib/cx";
import { classesAlignement, type Alignement } from "./alignement";

type HeroTitleProps = {
  line1: React.ReactNode;
  line2?: React.ReactNode;
  align?: Alignement;
};

export default function HeroTitle({
  line1,
  line2,
  align = "center",
}: HeroTitleProps) {
  return (
    <h1
      className={cx(
        "text-ink font-bold tracking-tight leading-[1.05]",
        "text-4xl sm:text-5xl md:text-6xl",
        classesAlignement[align],
      )}
    >
      <span className="block">{line1}</span>
      {line2 ? <span className="block mt-2">{line2}</span> : null}
    </h1>
  );
}
