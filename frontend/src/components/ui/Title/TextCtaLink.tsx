import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

type TextCtaLinkProps = {
  href: string;
  children: React.ReactNode;
};

export default function TextCtaLink({ href, children }: TextCtaLinkProps) {
  // Un `<a>` vers un chemin interne rechargerait tout le bundle : d'où le routeur dans `ui/`.
  return (
    <Link
      to={href}
      className="group inline-flex items-center gap-2 text-lg font-medium hover:text-accent"
    >
      <span>{children}</span>

      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
    </Link>
  );
}
