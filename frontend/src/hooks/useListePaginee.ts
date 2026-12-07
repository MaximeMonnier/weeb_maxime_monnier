import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "../lib/api";
import { statutDe, toFormErrors } from "../lib/apiErrors";
import { listeRetenue, retenirLaListe, versionDesListes } from "../lib/memoireDesListes";
import type { Page } from "../types/pagination";

// `rang` : le rechargement en cours à l'ajout. Le suivant rend l'élément, ou dit qu'il n'est plus.
type Ajout<T> = { element: T; rang: number };

type Etat<T> = {
  // Adresse qui a produit l'état : la réponse d'une autre adresse ne le touche pas.
  url: string;
  entree: string | undefined;
  // Version de la mémoire au départ de la première page : périmée, la liste n'y retourne pas.
  version: number;
  elements: T[] | null;
  // Posés par `ajouter`, hors des pages : ils suivent la liste sans repasser par l'API.
  ajouts: Ajout<T>[];
  pageSuivante: number | null;
  chargement: boolean;
  erreur: string | null;
  // Rendu par la mémoire au retour arrière : la première page n'est pas à demander.
  retenu: boolean;
};

const adressePage = (url: string, numero: number) =>
  `${url}${url.includes("?") ? "&" : "?"}${new URLSearchParams({ page: String(numero) })}`;

function etatDeDepart<T>(url: string, entree: string | undefined): Etat<T> {
  const retenu = entree && listeRetenue<Etat<T>>(entree, url);
  if (retenu) return { ...retenu, retenu: true };
  return {
    url,
    entree,
    version: versionDesListes(),
    elements: null,
    ajouts: [],
    pageSuivante: null,
    // La première page part dès le montage, et à chaque nouvelle adresse.
    chargement: true,
    erreur: null,
    retenu: false,
  };
}

// `url` : la première page, sans `page=`. `entree` : la clé de l'entrée d'historique, pour que le
// retour arrière rende la liste telle quelle ; sans elle, rien n'est gardé.
export function useListePaginee<T extends { id: number }>(url: string, entree?: string) {
  const [etat, setEtat] = useState<Etat<T>>(() => etatDeDepart(url, entree));
  // Pendant le rendu, et non dans un effet : l'ancienne liste ne s'affiche pas sous la nouvelle adresse.
  // Une autre entrée à la même adresse est un clic vers la page affichée : il relit l'API.
  if (etat.url !== url || etat.entree !== entree) setEtat(etatDeDepart(url, entree));

  // Compte les rechargements : une réponse partie avant le dernier n'est plus celle de la liste.
  const rechargements = useRef(0);
  // L'adresse affichée : un envoi lent rappelle le `recharger` du rendu où il est parti.
  const adresseAffichee = useRef(url);

  // `next` est une URL absolue qu'apiFetch préfixerait deux fois : seule sa présence sert.
  const charger = useCallback((adresse: string, numero: number) => {
    if (numero === 1) rechargements.current += 1;
    const rang = rechargements.current;
    const version = versionDesListes();

    const appliquer = (suite: (avant: Etat<T>) => Etat<T>) => {
      if (rang !== rechargements.current) return;
      setEtat((avant) => (avant.url === adresse ? suite(avant) : avant));
    };

    apiFetch<Page<T>>(adressePage(adresse, numero))
      .then((page) =>
        appliquer((avant) => {
          const dejaAffiches = numero === 1 ? [] : (avant.elements ?? []);
          const ids = new Set(dejaAffiches.map((element) => element.id));
          return {
            ...avant,
            version: numero === 1 ? version : avant.version,
            // Un élément publié entre deux pages ramène le dernier de la précédente.
            elements: [
              ...dejaAffiches,
              ...page.results.filter((element) => !ids.has(element.id)),
            ],
            // Seul un rechargement abouti retire les ajouts d'avant lui : en panne, ils restent affichés.
            ajouts:
              numero === 1
                ? avant.ajouts.filter((ajout) => ajout.rang >= rang)
                : avant.ajouts,
            pageSuivante: page.next ? numero + 1 : null,
            chargement: false,
            erreur: null,
          };
        }),
      )
      .catch((err: unknown) =>
        appliquer((avant) =>
          // Un 404 au-delà de la page 1 : une suppression a raccourci la liste.
          numero > 1 && statutDe(err) === 404
            ? { ...avant, pageSuivante: null, chargement: false, erreur: null }
            : { ...avant, chargement: false, erreur: toFormErrors(err, []).formError },
        ),
      );
  }, []);

  useEffect(() => {
    adresseAffichee.current = url;
    if (!etat.retenu) charger(url, 1);
    // Aucune lecture ne part : celle de l'entrée quittée ne doit pas toucher la liste rendue.
    else rechargements.current += 1;
  }, [charger, url, entree, etat.retenu]);

  // Ni en attente ni en échec : le retour arrière ne rend qu'une liste confirmée par l'API.
  useEffect(() => {
    if (!etat.entree || !etat.elements || etat.chargement || etat.erreur) return;
    if (etat.version === versionDesListes()) retenirLaListe(etat.entree, etat.url, etat);
  }, [etat]);

  // Au clic, hors de l'effet : un setState synchrone y relancerait un rendu.
  const demarrer = (adresse: string, numero: number) => {
    setEtat((avant) => (avant.url === adresse ? { ...avant, chargement: true } : avant));
    charger(adresse, numero);
  };

  // Un ajout dont la page est arrivée reste à sa place dans la page : jamais deux fois.
  const dejaLa = new Set(etat.elements?.map((element) => element.id));
  const aPoser = etat.ajouts
    .map(({ element }) => element)
    .filter((element) => !dejaLa.has(element.id));

  return {
    elements: aPoser.length === 0 ? etat.elements : [...(etat.elements ?? []), ...aPoser],
    pageSuivante: etat.pageSuivante,
    chargement: etat.chargement,
    erreur: etat.erreur,
    voirPlus: () => {
      if (etat.pageSuivante !== null && !etat.chargement) {
        demarrer(url, etat.pageSuivante);
      }
    },
    // Sans verrou, « voir plus » partirait au rang du rechargement et serait cru à jour.
    recharger: () => demarrer(adresseAffichee.current, 1),
    ajouter: (element: T) => {
      const rang = rechargements.current;
      setEtat((avant) =>
        // L'élément appartient à l'adresse où il a été écrit.
        avant.url === url
          ? {
              ...avant,
              ajouts: [
                ...avant.ajouts.filter((ajout) => ajout.element.id !== element.id),
                { element, rang },
              ],
            }
          : avant,
      );
    },
  };
}
