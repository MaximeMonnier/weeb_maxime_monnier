import { useEffect, useRef, useState } from "react";

// Hors des pages lues : un élément publié s'affiche sans repasser par l'API.
export function useAjouts<T extends { id: number }>(
  lus: T[] | null,
  relire: () => Promise<boolean>,
) {
  const [ajouts, setAjouts] = useState<readonly T[]>([]);
  // Un masquage lent rappelle le `recharger` d'un rendu passé.
  const courants = useRef(ajouts);
  useEffect(() => {
    courants.current = ajouts;
  }, [ajouts]);

  // Un ajout dont la page est arrivée reste à sa place dans la page : jamais deux fois.
  const dejaLa = new Set(lus?.map(({ id }) => id));
  const aPoser = ajouts.filter(({ id }) => !dejaLa.has(id));

  return {
    elements: aPoser.length === 0 ? lus : [...(lus ?? []), ...aPoser],
    ajouter: (element: T) =>
      setAjouts((avant) => [...avant.filter(({ id }) => id !== element.id), element]),
    // Seule une relecture aboutie retire les ajouts d'avant elle : en panne, ils restent affichés.
    recharger: async () => {
      const auDepart = courants.current;
      if (await relire()) {
        setAjouts((restes) => restes.filter((ajout) => !auDepart.includes(ajout)));
      }
    },
  };
}
