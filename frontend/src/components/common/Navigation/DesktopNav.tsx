import type { NavItem } from "../../../types/navigation";
import LienDeMenu from "./LienDeMenu";

type DesktopNavProps = {
  navItems: NavItem[];
};

export default function DesktopNav({ navItems }: DesktopNavProps) {
  return (
    <div className="hidden md:flex items-center gap-1">
      {navItems.map((item) => (
        <LienDeMenu key={item.to} item={item} />
      ))}
    </div>
  );
}
