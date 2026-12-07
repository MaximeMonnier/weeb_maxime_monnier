import { useRef, type ReactNode } from "react";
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
  const finDeListe = useRef<HTMLParagraphElement>(null);
  // Un élément ajouté peut s'afficher sans que la liste ait été lue.
  const toutEstLu = !!nombre && pageSuivante === null && !chargement && !erreur;
  const annonce =
    nombre === null && chargement ? "Chargement…" : nombre === 0 ? messageSiVide : null;

  return (
    <>
      {/* Toujours montée : une région live apparue avec son texte n'est pas annoncée. */}
      <p role="status" className="text-ink-soft">
        {annonce}
      </p>
      {children}
      <div className="mt-6">
        <ErrorAlert message={erreur} />
      </div>
      {pageSuivante !== null && (
        <BoutonVoirPlus
          chargement={chargement}
          onClick={onVoirPlus}
          finDeListe={finDeListe}
        >
          {libelleVoirPlus}
        </BoutonVoirPlus>
      )}
      <p ref={finDeListe} tabIndex={-1} className="sr-only">
        {toutEstLu && "Fin de la liste."}
      </p>
    </>
  );
}
