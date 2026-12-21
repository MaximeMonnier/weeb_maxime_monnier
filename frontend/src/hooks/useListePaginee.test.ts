import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, waitFor } from "@testing-library/react";

import { useListePaginee } from "./useListePaginee";
import { adressesAppelees, type ElementDeListe, elementsDe, ids } from "../test/listes";
import { rendreLeHook } from "../test/rendu";
import {
  appelReseau,
  BASE,
  couperLeReseau,
  reponse,
  reponseDifferee,
  reponsePage,
  retablirLeReseau,
} from "../test/reseau";

beforeEach(couperLeReseau);

afterEach(() => {
  cleanup();
  retablirLeReseau();
});

describe("useListePaginee", () => {
  it("vide la liste à un changement d'adresse et ignore la page tardive de l'ancienne", async () => {
    const { promesse, livrer: repondreALAncienne } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), `${BASE}/articles/?page=2`))
      .mockReturnValueOnce(promesse)
      .mockResolvedValueOnce(reponsePage(elementsDe(2)));
    const { result, rerender } = rendreLeHook(
      ({ url }) => useListePaginee<ElementDeListe>(url),
      { initialProps: { url: "/articles/" } },
    );
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1]));
    act(() => result.current.voirPlus());

    rerender({ url: "/articles/?q=x" });
    expect(result.current.elements).toBeNull();
    expect(result.current.pageSuivante).toBeNull();
    await waitFor(() => expect(ids(result.current.elements)).toEqual([2]));

    await act(async () => {
      repondreALAncienne(reponsePage(elementsDe(3)));
    });
    expect(ids(result.current.elements)).toEqual([2]);
  });

  it("ne garde rien de l'ancienne adresse quand la première page de la nouvelle échoue", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), `${BASE}/articles/?page=2`))
      .mockResolvedValueOnce(reponse(500));
    const { result, rerender } = rendreLeHook(
      ({ url }) => useListePaginee<ElementDeListe>(url),
      { initialProps: { url: "/articles/" } },
    );
    await waitFor(() => expect(result.current.pageSuivante).toBe(2));

    rerender({ url: "/articles/?q=x" });
    await waitFor(() => expect(result.current.erreur).not.toBeNull());

    expect(result.current.elements).toBeNull();
    expect(result.current.pageSuivante).toBeNull();
  });

  it("repart de la page 1 sur recharger()", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), `${BASE}/articles/?page=2`))
      .mockResolvedValueOnce(reponsePage(elementsDe(2), `${BASE}/articles/?page=3`))
      .mockResolvedValueOnce(reponsePage(elementsDe(9, 1), `${BASE}/articles/?page=2`));
    const { result } = rendreLeHook(() => useListePaginee<ElementDeListe>("/articles/"));
    await waitFor(() => expect(result.current.pageSuivante).toBe(2));

    act(() => result.current.voirPlus());
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1, 2]));

    act(() => result.current.recharger());
    await waitFor(() => expect(ids(result.current.elements)).toEqual([9, 1]));
    expect(adressesAppelees().at(-1)).toBe(`${BASE}/articles/?page=1`);
    // Les pages d'après ne sont pas relues d'office.
    expect(appelReseau).toHaveBeenCalledTimes(3);
    expect(result.current.pageSuivante).toBe(2);
  });

  it("ajoute page=<n> à une adresse qui porte déjà une requête, sans doubler le « ? »", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), `${BASE}/articles/?q=a&page=2`))
      .mockResolvedValueOnce(reponsePage(elementsDe(2)));
    const { result } = rendreLeHook(() =>
      useListePaginee<ElementDeListe>("/articles/?q=a&category=b"),
    );
    await waitFor(() => expect(result.current.pageSuivante).toBe(2));

    act(() => result.current.voirPlus());
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1, 2]));

    expect(adressesAppelees()).toEqual([
      `${BASE}/articles/?q=a&category=b&page=1`,
      `${BASE}/articles/?q=a&category=b&page=2`,
    ]);
  });
});

describe("useListePaginee — page suivante", () => {
  const PAGE_2 = `${BASE}/articles/?page=2`;

  // `suivantes` range les réponses d'après derrière la première, dans l'ordre des appels.
  async function afficherLaPremierePage(suivantes: () => void) {
    appelReseau.mockResolvedValueOnce(reponsePage(elementsDe(1), PAGE_2));
    suivantes();
    const rendu = rendreLeHook(() => useListePaginee<ElementDeListe>("/articles/"));
    await waitFor(() => expect(rendu.result.current.pageSuivante).toBe(2));
    return rendu.result;
  }

  it("écarte l'élément qu'un ajout a repoussé", async () => {
    const result = await afficherLaPremierePage(() =>
      appelReseau.mockResolvedValueOnce(reponsePage(elementsDe(1, 2))),
    );

    act(() => result.current.voirPlus());
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1, 2]));
  });

  it("est ignorée quand elle arrive après un rechargement", async () => {
    const { promesse, livrer } = reponseDifferee();
    const result = await afficherLaPremierePage(() =>
      appelReseau
        .mockReturnValueOnce(promesse)
        .mockResolvedValueOnce(reponsePage(elementsDe(9, 1))),
    );
    act(() => result.current.voirPlus());
    act(() => result.current.recharger());
    await waitFor(() => expect(ids(result.current.elements)).toEqual([9, 1]));

    const tardive = reponsePage(elementsDe(2));
    livrer(tardive);
    await waitFor(() => expect(tardive.json).toHaveBeenCalled());
    await act(async () => {});

    expect(ids(result.current.elements)).toEqual([9, 1]);
  });

  it("ne part pas pendant un rechargement", async () => {
    const result = await afficherLaPremierePage(() =>
      appelReseau.mockReturnValueOnce(new Promise(() => {})),
    );
    act(() => result.current.recharger());

    act(() => result.current.voirPlus());

    expect(adressesAppelees()).toEqual([
      `${BASE}/articles/?page=1`,
      `${BASE}/articles/?page=1`,
    ]);
  });

  it("garde la liste et le numéro après une panne, puis retire le numéro et le message quand la page a disparu", async () => {
    const result = await afficherLaPremierePage(() =>
      appelReseau
        .mockResolvedValueOnce(reponse(500))
        .mockResolvedValueOnce(reponse(404, { detail: "Page non valide." })),
    );

    act(() => result.current.voirPlus());
    await waitFor(() => expect(result.current.erreur).not.toBeNull());
    expect(ids(result.current.elements)).toEqual([1]);
    expect(result.current.pageSuivante).toBe(2);

    act(() => result.current.voirPlus());
    await waitFor(() => expect(result.current.pageSuivante).toBeNull());
    expect(result.current.erreur).toBeNull();
    expect(ids(result.current.elements)).toEqual([1]);
  });

  it("ne garde que la première page quand un rechargement échoue, et propose la suivante", async () => {
    const result = await afficherLaPremierePage(() =>
      appelReseau
        .mockResolvedValueOnce(reponsePage(elementsDe(2)))
        .mockResolvedValueOnce(reponse(500)),
    );
    act(() => result.current.voirPlus());
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1, 2]));

    act(() => result.current.recharger());

    await waitFor(() => expect(result.current.erreur).not.toBeNull());
    expect(ids(result.current.elements)).toEqual([1]);
    expect(result.current.pageSuivante).toBe(2);
  });

  it("efface le message d'un échec en arrivant", async () => {
    const result = await afficherLaPremierePage(() =>
      appelReseau
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValueOnce(reponsePage(elementsDe(2))),
    );

    act(() => result.current.voirPlus());
    await waitFor(() => expect(result.current.erreur).not.toBeNull());
    act(() => result.current.voirPlus());

    await waitFor(() => expect(ids(result.current.elements)).toEqual([1, 2]));
    expect(result.current.erreur).toBeNull();
  });
});

describe("useListePaginee — ajouter", () => {
  const PAGE_2 = `${BASE}/articles/?page=2`;

  it("garde un élément ajouté en fin de liste, sans doublon quand sa page arrive", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), PAGE_2))
      .mockResolvedValueOnce(reponsePage(elementsDe(2), `${BASE}/articles/?page=3`))
      .mockResolvedValueOnce(reponsePage(elementsDe(9, 10)));
    const { result } = rendreLeHook(() => useListePaginee<ElementDeListe>("/articles/"));
    await waitFor(() => expect(result.current.pageSuivante).toBe(2));

    act(() => result.current.ajouter({ id: 9 }));
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1, 9]));

    act(() => result.current.voirPlus());
    await waitFor(() => expect(result.current.pageSuivante).toBe(3));
    expect(ids(result.current.elements)).toEqual([1, 2, 9]);

    act(() => result.current.voirPlus());
    await waitFor(() => expect(result.current.pageSuivante).toBeNull());
    expect(ids(result.current.elements)).toEqual([1, 2, 9, 10]);
  });

  it("garde un élément ajouté avant l'arrivée de la première page", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValueOnce(promesse);
    const { result } = rendreLeHook(() => useListePaginee<ElementDeListe>("/articles/"));

    act(() => result.current.ajouter({ id: 9 }));
    await waitFor(() => expect(ids(result.current.elements)).toEqual([9]));

    await act(async () => {
      livrer(reponsePage(elementsDe(1)));
    });
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1, 9]));
  });

  it("vide les éléments ajoutés sur recharger() et à un changement d'adresse", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1)))
      .mockResolvedValueOnce(reponsePage(elementsDe(1)))
      .mockResolvedValueOnce(reponsePage(elementsDe(5)));
    const { result, rerender } = rendreLeHook(
      ({ url }) => useListePaginee<ElementDeListe>(url),
      { initialProps: { url: "/articles/" } },
    );
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1]));

    act(() => result.current.ajouter({ id: 2 }));
    act(() => result.current.recharger());
    await waitFor(() => expect(result.current.chargement).toBe(false));
    expect(ids(result.current.elements)).toEqual([1]);

    act(() => result.current.ajouter({ id: 3 }));
    rerender({ url: "/articles/?q=x" });
    await waitFor(() => expect(ids(result.current.elements)).toEqual([5]));
  });

  it("garde un élément ajouté quand le rechargement échoue", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), PAGE_2))
      .mockResolvedValueOnce(reponse(500))
      .mockResolvedValueOnce(reponsePage(elementsDe(2)));
    const { result } = rendreLeHook(() => useListePaginee<ElementDeListe>("/articles/"));
    await waitFor(() => expect(result.current.pageSuivante).toBe(2));
    act(() => result.current.ajouter({ id: 9 }));

    act(() => result.current.recharger());
    await waitFor(() => expect(result.current.erreur).not.toBeNull());
    expect(ids(result.current.elements)).toEqual([1, 9]);

    act(() => result.current.voirPlus());
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1, 2, 9]));
  });
});

describe("useListePaginee — adresse changée pendant un envoi", () => {
  // Le `recharger` et l'`ajouter` d'avant le changement, comme les garde un envoi lent.
  async function changerDAdresse() {
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1)))
      .mockResolvedValueOnce(reponsePage(elementsDe(5)))
      .mockResolvedValueOnce(reponsePage(elementsDe(6, 5)));
    const { result, rerender } = rendreLeHook(
      ({ url }) => useListePaginee<ElementDeListe>(url),
      { initialProps: { url: "/articles/" } },
    );
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1]));
    const ancien = result.current;
    rerender({ url: "/articles/?q=x" });
    await waitFor(() => expect(ids(result.current.elements)).toEqual([5]));
    return { result, ancien };
  }

  it("recharge la liste affichée", async () => {
    const { result, ancien } = await changerDAdresse();

    act(() => ancien.recharger());

    await waitFor(() => expect(ids(result.current.elements)).toEqual([6, 5]));
    expect(adressesAppelees().at(-1)).toBe(`${BASE}/articles/?q=x&page=1`);
  });

  it("n'ajoute pas à la liste affichée l'élément d'une autre", async () => {
    const { result, ancien } = await changerDAdresse();

    act(() => ancien.ajouter({ id: 9 }));

    expect(ids(result.current.elements)).toEqual([5]);
  });
});
