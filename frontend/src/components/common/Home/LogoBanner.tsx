import { useState, type ComponentType } from "react";

import BoutonPause from "../../ui/Button/BoutonPause";
import { cx } from "../../../lib/cx";
import {
  LogoArtVenue,
  LogoShells,
  LogoSmartFinder,
  LogoWaves,
  LogoZoomerr,
} from "./Logos";

type Brand = {
  name: string;
  Logo: ComponentType<{ className?: string }>;
};

const brands: Brand[] = [
  { name: "SmartFinder", Logo: LogoSmartFinder },
  { name: "Zoomerr", Logo: LogoZoomerr },
  { name: "SHELLS", Logo: LogoShells },
  { name: "WAVES", Logo: LogoWaves },
  { name: "ArtVenue", Logo: LogoArtVenue },
];

const LogoItem = ({
  brand,
  isLoopCopy,
}: {
  brand: Brand;
  isLoopCopy: boolean;
}) => {
  return (
    <div
      aria-hidden={isLoopCopy || undefined}
      className="flex min-w-max items-center gap-2 px-6 py-2"
    >
      {/* Masqué : le `<span>` nomme déjà la marque. */}
      <brand.Logo className="h-14 w-auto text-ink-soft opacity-70 transition-opacity duration-200 hover:opacity-100" />
      <span className="text-ink-soft text-sm">{brand.name}</span>
    </div>
  );
};

export default function LogoBanner() {
  const [enPause, setEnPause] = useState(false);

  return (
    <section aria-label="Bandeau des marques" className="w-full py-6">
      <div className="marquee-mask">
        <div className={cx("marquee-track", enPause && "en-pause")}>
          {/* La copie ne sert qu'à boucler : masquée aux lecteurs d'écran. */}
          {[false, true].map((isLoopCopy) => (
            <div key={String(isLoopCopy)} className="marquee-group">
              {brands.map((brand) => (
                <LogoItem
                  key={brand.name}
                  brand={brand}
                  isLoopCopy={isLoopCopy}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 flex justify-center motion-reduce:hidden">
        <BoutonPause
          enPause={enPause}
          onClick={() => setEnPause((courante) => !courante)}
        />
      </div>
    </section>
  );
}
