import { cx } from "../../../lib/cx";
import type { NavItem } from "../../../types/navigation";
import ActionsDuCompte from "./ActionsDuCompte";
import LienDeMenu from "./LienDeMenu";

type MobileMenuProps = {
  id: string;
  isOpen: boolean;
  isAuthenticated: boolean;
  navItems: NavItem[];
  onClose: () => void;
  onLogout: () => void;
};

export default function MobileMenu({
  id,
  isOpen,
  isAuthenticated,
  navItems,
  onClose,
  onLogout,
}: MobileMenuProps) {
  return (
    // Replié, il n'est caché que visuellement : sans `inert`, ses liens restent au clavier.
    // Ouvert, il défile : sur un téléphone couché, son dernier bouton passerait sous l'écran.
    <div
      id={id}
      inert={!isOpen}
      className={cx(
        "px-6 md:hidden transition-all duration-300 ease-in-out",
        isOpen
          ? "max-h-[calc(100dvh-8rem)] overflow-y-auto opacity-100"
          : "max-h-0 overflow-hidden opacity-0",
      )}
    >
      <div className="bg-surface-alt border-t border-line">
        <div className="container-custom py-4">
          <div className="flex flex-col gap-2">
            {navItems.map((item) => (
              <LienDeMenu key={item.to} item={item} mobile onClick={onClose} />
            ))}

            <ActionsDuCompte
              isAuthenticated={isAuthenticated}
              mobile
              onClose={onClose}
              onLogout={onLogout}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
