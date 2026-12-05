import type { ReactNode } from "react";
import ErrorAlert from "../Alert/ErrorAlert";
import BoutonVoirPlus from "../Button/BoutonVoirPlus";

type HabillageListePagineeProps = {
  // `null` tant que la première page n'est pas arrivée.
  nombre: number | null;
  messageSiVide: string;
  libelleVoirPlus: string;
  erreur: string | null;
  pageSuivante: number | null;
  chargement: boolean;
  onVoirPlus: () => void;
  // Le conteneur des éléments, qui porte `aria-busy`.
  children: ReactNode;
};

export default function HabillageListePaginee({
  nombre,
  messageSiVide,
  libelleVoirPlus,
  erreur,
  pageSuivante,
  chargement,
  onVoirPlus,
  children,
}: HabillageListePagineeProps) {
  return (
    <>
      {nombre === null && chargement && (
        <p role="status" className="text-ink-soft">
          Chargement…
        </p>
      )}
      {nombre === 0 && <p className="text-ink-soft">{messageSiVide}</p>}
      {children}
      <div className="mt-6">
        <ErrorAlert message={erreur} />
      </div>
      {pageSuivante !== null && (
        <BoutonVoirPlus chargement={chargement} onClick={onVoirPlus}>
          {libelleVoirPlus}
        </BoutonVoirPlus>
      )}
    </>
  );
}
