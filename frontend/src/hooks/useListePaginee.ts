import { useEffect, useRef } from "react";
import {
  skipToken,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { apiFetch } from "../lib/api";
import { statutDe, toFormErrors } from "../lib/apiErrors";
import { CLE_LISTES } from "../lib/queryClient";
import type { Page } from "../types/pagination";

const adressePage = (url: string, numero: number) =>
  `${url}${url.includes("?") ? "&" : "?"}${new URLSearchParams({ page: String(numero) })}`;

const cleDe = (url: string, entree: string | undefined) => [...CLE_LISTES, url, entree];

// Les ajouts de `ajouter` ont leur entrée : le cache des pages est réécrit à chaque lecture.
const cleDesAjouts = (cle: unknown[]) => [...cle, "ajouts"];

function aPlat<T extends { id: number }>({ pages }: InfiniteData<Page<T>, number>) {
  const vus = new Set<number>();
  // Un élément publié entre deux pages ramène le dernier de la précédente.
  const elements = pages
    .flatMap(({ results }) => results)
    .filter(({ id }) => !vus.has(id) && vus.add(id));
  return { elements, pages: pages.length };
}

// `url` : la première page, sans `page=`. `entree` : la clé de l'entrée d'historique, pour que le
// retour arrière rende la liste du cache telle quelle ; sans elle, rien n'est gardé.
export function useListePaginee<T extends { id: number }>(url: string, entree?: string) {
  const client = useQueryClient();
  const cle = cleDe(url, entree);
  const cleAjouts = cleDesAjouts(cle);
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
      // Seul un rechargement abouti retire les ajouts d'avant lui : en panne, ils restent affichés.
      const ajoutsAuDepart = pageParam === 1 ? (client.getQueryData<T[]>(cleAjouts) ?? []) : [];
      let page: Page<T>;
      try {
        // `next` est une URL absolue qu'apiFetch préfixerait deux fois : seule sa présence sert.
        page = await apiFetch<Page<T>>(adressePage(url, pageParam));
      } catch (err) {
        // Un 404 au-delà de la page 1 : une suppression a raccourci la liste.
        if (pageParam > 1 && statutDe(err) === 404) {
          return { count: 0, next: null, previous: null, results: [] } satisfies Page<T>;
        }
        throw err;
      }
      if (ajoutsAuDepart.length > 0) {
        client.setQueryData<T[]>(cleAjouts, (restes = []) =>
          restes.filter((ajout) => !ajoutsAuDepart.includes(ajout)),
        );
      }
      return page;
    },
    getNextPageParam: (derniere, _pages, dernierNumero) =>
      derniere.next ? dernierNumero + 1 : undefined,
    select: aPlat<T>,
    ...duree,
  });

  // Posés par `ajouter`, hors des pages : ils suivent la liste sans repasser par l'API.
  const { data: ajouts = [] } = useQuery<T[]>({
    queryKey: cleAjouts,
    queryFn: skipToken,
    ...(entree ? {} : { gcTime: 0 }),
  });

  // Un ajout dont la page est arrivée reste à sa place dans la page : jamais deux fois.
  const dejaLa = new Set(lue.data?.elements.map(({ id }) => id));
  const aPoser = ajouts.filter(({ id }) => !dejaLa.has(id));
  const elements =
    aPoser.length === 0 ? (lue.data?.elements ?? null) : [...(lue.data?.elements ?? []), ...aPoser];

  return {
    elements,
    pageSuivante: lue.hasNextPage ? (lue.data?.pages ?? 0) + 1 : null,
    chargement: lue.isFetching,
    erreur: lue.error ? toFormErrors(lue.error, []).formError : null,
    voirPlus: () => {
      // Dans le cache et non dans `lue` : sans verrou, « voir plus » couperait un rechargement parti dans le même tour.
      if (!lue.hasNextPage || client.isFetching({ queryKey: cle, exact: true }) > 0) return;
      void lue.fetchNextPage();
    },
    recharger: () => {
      const cleAffichee = cleDe(affichee.current.url, affichee.current.entree);
      // Repart de la première page : les suivantes ne se relisent pas toutes.
      client.setQueryData<InfiniteData<Page<T>, number>>(
        cleAffichee,
        (donnees) =>
          donnees && {
            pages: donnees.pages.slice(0, 1),
            pageParams: donnees.pageParams.slice(0, 1),
          },
      );
      void client.refetchQueries({ queryKey: cleAffichee, exact: true });
    },
    ajouter: (element: T) => {
      // L'élément appartient à l'adresse où il a été écrit.
      client.setQueryData<T[]>(cleAjouts, (avant = []) => [
        ...avant.filter(({ id }) => id !== element.id),
        element,
      ]);
    },
  };
}
