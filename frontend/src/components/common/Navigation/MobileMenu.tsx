import { Link, NavLink as RRNavLink } from "react-router-dom";
import Button from "../../ui/Button/Button";
import { buttonClasses } from "../../ui/Button/buttonClasses";
import { cx } from "../../../lib/cx";
import {
  LIEN_CONNEXION,
  LIEN_INSCRIPTION,
  LIEN_MES_ARTICLES,
} from "../../../lib/navigation";
import type { NavItem } from "../../../types/navigation";

type MobileMenuProps = {
  isOpen: boolean;
  isAuthenticated: boolean;
  navItems: NavItem[];
  onClose: () => void;
  onLogout: () => void;
};

export default function MobileMenu({
  isOpen,
  isAuthenticated,
  navItems,
  onClose,
  onLogout,
}: MobileMenuProps) {
  return (
    // Replié, il n'est caché que visuellement : sans `inert`, ses liens restent au clavier.
    <div
      inert={!isOpen}
      className={cx(
        "px-6 md:hidden overflow-hidden transition-all duration-300 ease-in-out",
        isOpen ? "max-h-96 opacity-100" : "max-h-0 opacity-0",
      )}
    >
      <div className="bg-surface-alt border-t border-line">
        <div className="container-custom py-4">
          <div className="flex flex-col gap-2">
            {navItems.map((item) => (
              <RRNavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={({ isActive }) =>
                  cx(
                    "nav-link block py-3 px-4 rounded-lg hover:bg-surface-hover",
                    isActive && "active",
                  )
                }
              >
                {item.label}
              </RRNavLink>
            ))}

            {isAuthenticated ? (
              <>
                <RRNavLink
                  to={LIEN_MES_ARTICLES.to}
                  onClick={onClose}
                  className={({ isActive }) =>
                    cx(
                      "nav-link block py-3 px-4 rounded-lg hover:bg-surface-hover",
                      isActive && "active",
                    )
                  }
                >
                  {LIEN_MES_ARTICLES.label}
                </RRNavLink>

                <Button
                  type="button"
                  variant="outline"
                  fullWidth
                  className="mt-4"
                  onClick={onLogout}
                >
                  Se déconnecter
                </Button>
              </>
            ) : (
              <>
                <RRNavLink
                  to={LIEN_CONNEXION.to}
                  onClick={onClose}
                  className="nav-link block py-3 px-4 rounded-lg hover:bg-surface-hover"
                >
                  {LIEN_CONNEXION.label}
                </RRNavLink>

                <Link
                  to={LIEN_INSCRIPTION.to}
                  onClick={onClose}
                  className={buttonClasses({
                    size: "cta",
                    fullWidth: true,
                    className: "mt-4",
                  })}
                >
                  {LIEN_INSCRIPTION.label}
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
