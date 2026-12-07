import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "../lib/api";
import { statutDe, toFormErrors } from "../lib/apiErrors";
import type { Page } from "../types/pagination";

type Etat<T> = {
  // Adresse qui a produit l'état : une autre adresse le rend caduc sans setState.
  url: string;
  elements: T[] | null;
  // Posés par `ajouter`, hors des pages : ils suivent la liste sans repasser par l'API.
  ajoutes: T[];
  pageSuivante: number | null;
  chargement: boolean;
  erreur: string | null;
};

const adressePage = (url: string, numero: number) =>
  `${url}${url.includes("?") ? "&" : "?"}${new URLSearchParams({ page: String(numero) })}`;

const etatVide = <T,>(url: string): Etat<T> => ({
  url,
  elements: null,
  ajoutes: [],
  pageSuivante: null,
  // La première page part dès le montage, et à chaque nouvelle adresse.
  chargement: true,
  erreur: null,
});

const etatDe = <T,>(etat: Etat<T>, url: string): Etat<T> =>
  etat.url === url ? etat : etatVide<T>(url);

// `url` : la première page, sans `page=`.
export function useListePaginee<T extends { id: number }>(url: string) {
  const [etat, setEtat] = useState<Etat<T>>(() => etatVide(url));

  // Compte les rechargements : une réponse partie avant le dernier n'est plus celle de la liste.
  const rechargements = useRef(0);

  // `next` est une URL absolue qu'apiFetch préfixerait deux fois : seule sa présence sert.
  const charger = useCallback(
    (numero: number) => {
      if (numero === 1) rechargements.current += 1;
      const rang = rechargements.current;
      const estAJour = () => rang === rechargements.current;

      apiFetch<Page<T>>(adressePage(url, numero))
        .then((page) => {
          if (!estAJour()) return;
          setEtat((avant) => {
            const { elements: dejaAffiches, ajoutes } = etatDe(avant, url);
            const ids = new Set(dejaAffiches?.map((element) => element.id));
            return {
              url,
              ajoutes,
              // Un élément publié entre deux pages ramène le dernier de la précédente.
              elements:
                numero === 1 || dejaAffiches === null
                  ? page.results
                  : [
                      ...dejaAffiches,
                      ...page.results.filter((element) => !ids.has(element.id)),
                    ],
              pageSuivante: page.next ? numero + 1 : null,
              chargement: false,
              erreur: null,
            };
          });
        })
        .catch((err: unknown) => {
          if (!estAJour()) return;
          setEtat((avant) => {
            const base = etatDe(avant, url);
            // Un 404 au-delà de la page 1 : une suppression a raccourci la liste.
            return numero > 1 && statutDe(err) === 404
              ? { ...base, pageSuivante: null, chargement: false, erreur: null }
              : { ...base, chargement: false, erreur: toFormErrors(err, []).formError };
          });
        });
    },
    [url],
  );

  useEffect(() => {
    charger(1);
  }, [charger]);

  // Au clic, hors de l'effet : un setState synchrone y relancerait un rendu.
  const demarrer = (numero: number) => {
    setEtat((avant) => ({
      ...etatDe(avant, url),
      // Un rechargement repart de l'API : ce qui a été ajouté y est, ou n'y est plus.
      ajoutes: numero === 1 ? [] : etatDe(avant, url).ajoutes,
      chargement: true,
    }));
    charger(numero);
  };

  const courant = etatDe(etat, url);

  // Un ajouté dont la page est arrivée reste à sa place dans la page : jamais deux fois.
  const dejaLa = new Set(courant.elements?.map((element) => element.id));
  const aPoser = courant.ajoutes.filter((element) => !dejaLa.has(element.id));
  const elements =
    aPoser.length === 0 ? courant.elements : [...(courant.elements ?? []), ...aPoser];

  return {
    elements,
    pageSuivante: courant.pageSuivante,
    chargement: courant.chargement,
    erreur: courant.erreur,
    voirPlus: () => {
      if (courant.pageSuivante !== null && !courant.chargement) {
        demarrer(courant.pageSuivante);
      }
    },
    // Sans verrou, « voir plus » partirait au rang du rechargement et serait cru à jour.
    recharger: () => demarrer(1),
    ajouter: (element: T) =>
      setEtat((avant) => {
        const base = etatDe(avant, url);
        return {
          ...base,
          ajoutes: [...base.ajoutes.filter(({ id }) => id !== element.id), element],
        };
      }),
  };
}
