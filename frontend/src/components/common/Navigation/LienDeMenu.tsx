import { NavLink } from "react-router-dom";
import { cx } from "../../../lib/cx";
import type { NavItem } from "../../../types/navigation";

type LienDeMenuProps = {
  item: NavItem;
  mobile?: boolean;
  onClick?: () => void;
};

export default function LienDeMenu({ item, mobile = false, onClick }: LienDeMenuProps) {
  return (
    <NavLink
      to={item.to}
      onClick={onClick}
      className={({ isActive }) =>
        cx(
          "nav-link",
          mobile && "block py-3 px-4 rounded-lg hover:bg-surface-hover",
          isActive && "active",
        )
      }
    >
      {item.label}
    </NavLink>
  );
}
