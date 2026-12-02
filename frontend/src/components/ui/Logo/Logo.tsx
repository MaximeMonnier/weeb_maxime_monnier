import { cx } from "../../../lib/cx";

type LogoProps = {
  size?: "md" | "lg";
};

const sizes: Record<NonNullable<LogoProps["size"]>, string> = {
  md: "text-2xl",
  lg: "text-3xl",
};

export default function Logo({ size = "md" }: LogoProps) {
  return (
    <span
      className={cx(
        "font-bold tracking-tight leading-none",
        "text-ink",
        sizes[size],
      )}
    >
      weeb
    </span>
  );
}
