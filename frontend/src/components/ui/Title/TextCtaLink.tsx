import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { cx } from "../../../lib/cx";

type TextCtaLinkProps = {
  href: string;
  children: React.ReactNode;
  hoverAccent?: boolean;
};

export default function TextCtaLink({
  href,
  children,
  hoverAccent = false,
}: TextCtaLinkProps) {
  const classes = cx(
    "group inline-flex items-center gap-2 text-lg font-medium focus-ring-primary",
    hoverAccent && "hover:text-accent",
  );

  // Un `<a>` vers un chemin interne rechargerait tout le bundle : d'où le routeur dans `ui/`.
  return (
    <Link to={href} className={classes}>
      <span>{children}</span>

      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
    </Link>
  );
}
