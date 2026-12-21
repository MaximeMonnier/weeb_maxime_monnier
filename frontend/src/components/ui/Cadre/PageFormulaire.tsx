import Cadre from "./Cadre";
import HeroTitle from "../Title/HeroTitle";
import TitreDOnglet from "../Title/TitreDOnglet";

type PageFormulaireProps = {
  onglet: string;
  line1: React.ReactNode;
  line2?: React.ReactNode;
  introduction?: string;
  largeur?: React.ComponentProps<typeof Cadre>["largeur"];
  children: React.ReactNode;
};

export default function PageFormulaire({
  onglet,
  line1,
  line2,
  introduction,
  largeur,
  children,
}: PageFormulaireProps) {
  return (
    <div className="container-custom">
      <TitreDOnglet>{onglet}</TitreDOnglet>
      <div className="flex flex-col items-center justify-center">
        <HeroTitle line1={line1} line2={line2} />
        {introduction && (
          <p className="text-center w-full md:w-1/2 py-6">{introduction}</p>
        )}
        <Cadre largeur={largeur}>{children}</Cadre>
      </div>
    </div>
  );
}
