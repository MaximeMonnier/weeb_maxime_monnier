import { Link } from "react-router-dom";

import Logo from "../ui/Logo/Logo";
import SocialLinks from "./SocialLinks";
import {
  CHEMINS,
  LIEN_A_PROPOS,
  LIEN_BLOG,
  LIEN_CONNEXION,
  LIEN_CONTACT,
  LIEN_INSCRIPTION,
} from "../../lib/navigation";
import { useIsAuthenticated } from "../../hooks/useIsAuthenticated";
import type { NavItem } from "../../types/navigation";

type FooterColumn = {
  title: string;
  links: NavItem[];
};

// Chaque `to` doit exister dans `ROUTES` (vérifié par `Footer.test.tsx` et `navigation.test.ts`).
const SITE_COLUMN: FooterColumn = {
  title: "SITE",
  links: [{ label: "Accueil", to: CHEMINS.accueil }, LIEN_BLOG, LIEN_A_PROPOS],
};

const VISITOR_LINKS: NavItem[] = [
  LIEN_CONNEXION,
  LIEN_INSCRIPTION,
  { label: "Mot de passe oublié", to: CHEMINS.motDePasseOublie },
];

const MEMBER_LINKS: NavItem[] = [
  { label: "Changer mon mot de passe", to: CHEMINS.changementDeMotDePasse },
  { label: "Supprimer mon compte", to: CHEMINS.suppressionDuCompte },
];

const LEGAL_COLUMN: FooterColumn = {
  title: "LÉGAL",
  links: [
    { label: "Conditions d'utilisation", to: CHEMINS.conditions },
    { label: "Politique de confidentialité", to: CHEMINS.confidentialite },
    LIEN_CONTACT,
  ],
};

const Footer = () => {
  const year = new Date().getFullYear();
  const isAuthenticated = useIsAuthenticated();

  const accountColumn: FooterColumn = {
    title: "COMPTE",
    links: isAuthenticated ? MEMBER_LINKS : VISITOR_LINKS,
  };

  const columns = [SITE_COLUMN, accountColumn, LEGAL_COLUMN];

  return (
    <footer className="footer">
      <div className="container-custom">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start">
            <Logo size="lg" />
          </div>

          <nav
            aria-label="Navigation du pied de page"
            className="grid w-full grid-cols-2 gap-10 sm:grid-cols-3 md:w-auto"
          >
            {columns.map((col) => (
              <div key={col.title} className="min-w-[140px]">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-ink-caption">
                  {col.title}
                </p>

                <ul className="mt-4 space-y-2">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <Link to={l.to} className="footer-link text-sm">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-10 flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-ink-faint">
            © {year} Weeb. Tous droits réservés.
          </p>

          <SocialLinks />
        </div>
      </div>
    </footer>
  );
};

export default Footer;
