import { useEffect, useRef } from "react";
import { useInfiniteQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { apiFetch } from "../lib/api";
import { statutDe, toFormErrors } from "../lib/apiErrors";
import { cleDeListe } from "../lib/queryClient";
import type { Page } from "../types/pagination";

const adressePage = (url: string, numero: number) =>
  `${url}${url.includes("?") ? "&" : "?"}${new URLSearchParams({ page: String(numero) })}`;

function aPlat<T extends { id: number }>({ pages }: InfiniteData<Page<T>, number>) {
  const vus = new Set<number>();
  // Un élément publié entre deux pages ramène le dernier de la précédente.
  return pages
    .flatMap(({ results }) => results)
    .filter(({ id }) => !vus.has(id) && vus.add(id));
}

// `url` : la première page, sans `page=`. `entree` : la clé de l'entrée d'historique, pour que le
// retour arrière rende la liste du cache telle quelle ; sans elle, rien n'est gardé.
export function useListePaginee<T extends { id: number }>(url: string, entree?: string) {
  const client = useQueryClient();
  const cle = cleDeListe(url, entree);
  // Une entrée d'historique est une lecture à elle : tant qu'aucun écrit ne l'a périmée, le retour
  // arrière ne relit rien, pendant les 5 minutes que le cache la garde après son dernier lecteur.
  // Sans entrée, la liste ne survit pas à son lecteur.
  const duree = entree ? { staleTime: Infinity } : { gcTime: 0 };

  // L'adresse affichée : un envoi lent rappelle le `recharger` du rendu où il est parti.
  const affichee = useRef({ url, entree });
  useEffect(() => {
    affichee.current = { url, entree };
  }, [url, entree]);

  const lue = useInfiniteQuery({
    queryKey: cle,
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      try {
        // `next` est une URL absolue qu'apiFetch préfixerait deux fois : seule sa présence sert.
        return await apiFetch<Page<T>>(adressePage(url, pageParam));
      } catch (err) {
        // Un 404 au-delà de la page 1 : une suppression a raccourci la liste.
        if (pageParam > 1 && statutDe(err) === 404) {
          return { count: 0, next: null, previous: null, results: [] } satisfies Page<T>;
        }
        throw err;
      }
    },
    getNextPageParam: (derniere, _pages, dernierNumero) =>
      derniere.next ? dernierNumero + 1 : undefined,
    select: aPlat<T>,
    ...duree,
  });

  return {
    elements: lue.data ?? null,
    resteUnePage: lue.hasNextPage,
    chargement: lue.isFetching,
    erreur: lue.error ? toFormErrors(lue.error, []).formError : null,
    voirPlus: () => {
      // Dans le cache et non dans `lue` : sans verrou, « voir plus » couperait un rechargement parti dans le même tour.
      if (!lue.hasNextPage || client.isFetching({ queryKey: cle, exact: true }) > 0) return;
      void lue.fetchNextPage();
    },
    recharger: () => {
      const cleAffichee = cleDeListe(affichee.current.url, affichee.current.entree);
      // Sans données, `refetchQueries` rejoindrait la lecture déjà partie, d'avant l'écriture.
      void client.cancelQueries({ queryKey: cleAffichee, exact: true });
      // Repart de la première page : les suivantes ne se relisent pas toutes.
      client.setQueryData<InfiniteData<Page<T>, number>>(
        cleAffichee,
        (donnees) =>
          donnees && {
            pages: donnees.pages.slice(0, 1),
            pageParams: donnees.pageParams.slice(0, 1),
          },
      );
      // Vrai si la première page est arrivée ; l'échec se lit déjà dans `erreur`.
      return client
        .refetchQueries({ queryKey: cleAffichee, exact: true }, { throwOnError: true })
        .then(
          () => true,
          () => false,
        );
    },
  };
}
