import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { buttonClasses } from "../../ui/Button/buttonClasses";
import Logo from "../../ui/Logo/Logo";
import ThemeToggle from "../ThemeToggle";
import ActionsDuCompte from "./ActionsDuCompte";
import DesktopNav from "./DesktopNav";
import MobileMenu from "./MobileMenu";
import { useTheme } from "../../../hooks/useTheme";
import { useIsAuthenticated } from "../../../hooks/useIsAuthenticated";
import { logout } from "../../../lib/session";
import { cx } from "../../../lib/cx";
import {
  CHEMINS,
  LIEN_A_PROPOS,
  LIEN_BLOG,
  LIEN_CONTACT,
} from "../../../lib/navigation";
import type { NavItem } from "../../../types/navigation";

const NAV_ITEMS: NavItem[] = [LIEN_BLOG, LIEN_A_PROPOS, LIEN_CONTACT];

function NavBar() {
  const { isDark, toggleTheme } = useTheme();
  const isAuthenticated = useIsAuthenticated();
  const navigate = useNavigate();

  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const idDuMenu = useId();
  const boutonDuMenu = useRef<HTMLButtonElement>(null);

  // Toute navigation le referme, retour arrière compris : aucun lien du menu n'y a été cliqué.
  const { key } = useLocation();
  const [cleAffichee, setCleAffichee] = useState(key);
  if (cleAffichee !== key) {
    setCleAffichee(key);
    setIsMobileMenuOpen(false);
  }

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const surTouche = (evenement: KeyboardEvent) => {
      if (evenement.key !== "Escape") return;
      setIsMobileMenuOpen(false);
      // Le focus était peut-être dans le menu, qui devient `inert` : il revient au bouton.
      boutonDuMenu.current?.focus();
    };
    document.addEventListener("keydown", surTouche);
    return () => document.removeEventListener("keydown", surTouche);
  }, [isMobileMenuOpen]);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 10);
    window.addEventListener("scroll", handleScroll);
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const toggleMobileMenu = () => setIsMobileMenuOpen((v) => !v);
  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const handleLogout = async () => {
    closeMobileMenu();
    // Avant la réponse : après, elle ramènerait à l'accueil qui est déjà parti ailleurs.
    navigate(CHEMINS.accueil);
    await logout();
  };

  return (
    <nav
      // Le pied de page a aussi son `nav` : sans nom, `e2e/` ne les départage pas.
      aria-label="Navigation principale"
      className={cx(
        "fixed top-0 left-0 right-0 z-50 transition-all duration-300",
        isScrolled
          ? "bg-surface shadow-md"
          : "bg-transparent",
      )}
    >
      <div className="container-custom py-6">
        <div className="flex items-center justify-between rounded-2xl bg-surface-alt p-4">
          <div className="flex items-center gap-6">
            <Link
              to={CHEMINS.accueil}
              className="rounded inline-flex items-center"
              aria-label="weeb, retour à l'accueil"
              onClick={closeMobileMenu}
            >
              <Logo size="md" />
            </Link>

            <DesktopNav navItems={NAV_ITEMS} />
          </div>

          <div className="hidden md:flex items-center">
            <ThemeToggle isDark={isDark} onToggle={toggleTheme} />

            <ActionsDuCompte
              isAuthenticated={isAuthenticated}
              onLogout={handleLogout}
            />
          </div>

          <div className="flex md:hidden items-center gap-2">
            <ThemeToggle isDark={isDark} onToggle={toggleTheme} />

            <button
              ref={boutonDuMenu}
              onClick={toggleMobileMenu}
              className={buttonClasses({
                variant: "ghost",
                size: "icon",
                rond: true,
              })}
              aria-label={
                isMobileMenuOpen ? "Fermer le menu" : "Ouvrir le menu"
              }
              aria-expanded={isMobileMenuOpen}
              aria-controls={idDuMenu}
            >
              {isMobileMenuOpen ? (
                <X className="h-6 w-6" />
              ) : (
                <Menu className="h-6 w-6" />
              )}
            </button>
          </div>
        </div>
      </div>

      <MobileMenu
        id={idDuMenu}
        isOpen={isMobileMenuOpen}
        isAuthenticated={isAuthenticated}
        navItems={NAV_ITEMS}
        onClose={closeMobileMenu}
        onLogout={handleLogout}
      />
    </nav>
  );
}

export default NavBar;
