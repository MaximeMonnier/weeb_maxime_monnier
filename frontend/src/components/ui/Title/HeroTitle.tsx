import { cx } from "../../../lib/cx";

type HeroTitleProps = {
  line1: React.ReactNode;
  line2?: React.ReactNode;
  as?: "h1" | "h2";
  align?: "center" | "left";
};

export default function HeroTitle({
  line1,
  line2,
  as = "h1",
  align = "center",
}: HeroTitleProps) {
  const Comp = as;

  return (
    <Comp
      className={cx(
        "text-ink font-bold tracking-tight leading-[1.05]",
        "text-4xl sm:text-5xl md:text-6xl",
        align === "center" ? "text-center" : "text-left",
      )}
    >
      <span className="block">{line1}</span>
      {line2 ? <span className="block mt-2">{line2}</span> : null}
    </Comp>
  );
}
