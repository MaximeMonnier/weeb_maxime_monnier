import { cx } from "../../../lib/cx";

export type ButtonVariant = "primary" | "outline" | "secondary" | "ghost";
export type ButtonSize = "sm" | "md" | "lg" | "cta" | "icon";

export type ButtonStyle = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  rond?: boolean;
  className?: string;
};

const base =
  "inline-flex cursor-pointer items-center justify-center gap-2 select-none " +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 " +
  "disabled:opacity-50 disabled:cursor-not-allowed " +
  "aria-disabled:opacity-50 aria-disabled:cursor-not-allowed";

const sizes: Record<ButtonSize, string> = {
  sm: "h-9 px-4 text-sm",
  md: "h-10 px-5 text-sm",
  lg: "h-11 px-6 text-base",
  cta: "px-6 py-3 text-base",
  icon: "touch-target p-0",
};

const variants: Record<ButtonVariant, string> = {
  primary:
    "font-medium transition-all duration-200 text-on-accent " +
    "bg-accent hover:bg-accent-hover " +
    "hover:-translate-y-[1px] hover:shadow-glow-primary active:translate-y-0 " +
    "focus-visible:outline-accent",

  outline:
    "font-medium transition-all duration-200 bg-transparent " +
    "text-ink border border-line-strong " +
    "hover:bg-surface-hover " +
    "focus-visible:outline-accent",

  secondary:
    "font-medium transition-all duration-200 bg-transparent " +
    "text-accent border-2 border-accent " +
    "hover:bg-accent hover:text-on-accent " +
    "focus-visible:outline-accent",

  ghost:
    "transition-colors duration-200 bg-transparent " +
    "text-ink hover:bg-surface-hover " +
    "focus-visible:outline-accent",
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  fullWidth = false,
  rond = false,
  className,
}: ButtonStyle = {}): string {
  return cx(
    base,
    sizes[size],
    variants[variant],
    fullWidth && "w-full",
    rond ? "rounded-full" : "rounded-button",
    className,
  );
}
