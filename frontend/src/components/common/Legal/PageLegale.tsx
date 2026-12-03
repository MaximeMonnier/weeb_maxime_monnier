import type { ReactNode } from "react";
import HeroTitle from "../../ui/Title/HeroTitle";
import SectionTitle from "../../ui/Title/SectionTitle";
import TitreDOnglet from "../../ui/Title/TitreDOnglet";

const MISE_A_JOUR = "31 octobre 2026";

export type SectionLegale = {
  titre: string;
  contenu: ReactNode;
};

type PageLegaleProps = {
  titre: string;
  introduction: ReactNode;
  sections: SectionLegale[];
};

const PageLegale = ({ titre, introduction, sections }: PageLegaleProps) => {
  return (
    <div className="container-custom">
      <TitreDOnglet>{titre}</TitreDOnglet>
      <div className="mb-10">
        <HeroTitle line1={<>{titre}</>} />
      </div>

      <div className="mx-auto max-w-3xl">
        <div className="bg-surface-alt border border-line rounded-lg p-6">
          <p className="text-ink-soft">{introduction}</p>
          <p className="text-ink-muted text-sm mt-4">
            Dernière mise à jour : {MISE_A_JOUR}.
          </p>
        </div>

        {sections.map((section, index) => (
          <section key={section.titre} className="py-8">
            <SectionTitle
              align="left"
              line1={
                <>
                  {index + 1}. {section.titre}
                </>
              }
            />
            <p className="text-ink-soft mt-4">{section.contenu}</p>
          </section>
        ))}
      </div>
    </div>
  );
};

export default PageLegale;
