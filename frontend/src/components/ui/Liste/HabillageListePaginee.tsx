import { useRef, type ReactNode } from "react";
import { useFocusApresAttente } from "../../../hooks/useFocusApresAttente";
import Alert from "../Alert/Alert";
import BoutonReessayer from "../Button/BoutonReessayer";
import BoutonVoirPlus from "../Button/BoutonVoirPlus";
import EnAttente from "../Attente/EnAttente";

type HabillageListePagineeProps = {
  // `null` tant que la première page n'est pas arrivée.
  nombre: number | null;
  messageSiVide: string;
  libelleVoirPlus: string;
  erreur: string | null;
  pageSuivante: number | null;
  chargement: boolean;
  onVoirPlus: () => void;
  // Relit la première page : sans elle, la liste n'a rien à montrer et « Voir plus » n'existe pas.
  onReessayer: () => void;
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
  onReessayer,
  children,
}: HabillageListePagineeProps) {
  const finDeListe = useRef<HTMLParagraphElement>(null);
  const statut = useRef<HTMLParagraphElement>(null);
  // Une reprise réussie retire « Réessayer » : le focus passe au début de la liste.
  const reessayer = useFocusApresAttente(chargement, statut);
  // Un élément ajouté peut s'afficher sans que la liste ait été lue.
  const toutEstLu = !!nombre && pageSuivante === null && !chargement && !erreur;

  return (
    <>
      {/* Toujours montée : une région live apparue avec son texte n'est pas annoncée. */}
      <p ref={statut} tabIndex={-1} role="status" className="text-ink-soft outline-none">
        {nombre === 0 && messageSiVide}
      </p>
      {nombre === null && chargement && (
        <div className="text-ink-soft">
          <EnAttente />
        </div>
      )}
      {children}
      <div className="mt-6">
        <Alert ton="erreur" message={erreur} />
        {/* Sur `pageSuivante` et non sur `nombre` : un ajout s'affiche sans que la première page soit lue. */}
        {erreur && pageSuivante === null && (
          <div className="mt-4">
            <BoutonReessayer ref={reessayer} onClick={onReessayer} />
          </div>
        )}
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
