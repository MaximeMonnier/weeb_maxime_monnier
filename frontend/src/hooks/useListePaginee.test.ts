import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

import { useListePaginee } from "./useListePaginee";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  reponseDifferee,
  reponsePage,
  retablirLeReseau,
} from "../test/reseau";

type Element = { id: number };

const BASE = import.meta.env.VITE_API_URL;

const elementsDe = (...ids: number[]): Element[] => ids.map((id) => ({ id }));

const ids = (elements: Element[] | null) => elements?.map((e) => e.id);

const adressesAppelees = () =>
  appelReseau.mock.calls.map(([adresse]) => adresse as string);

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
    const { result, rerender } = renderHook(
      ({ url }) => useListePaginee<Element>(url),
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
    const { result, rerender } = renderHook(
      ({ url }) => useListePaginee<Element>(url),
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
      .mockResolvedValueOnce(reponsePage(elementsDe(9, 1)));
    const { result } = renderHook(() => useListePaginee<Element>("/articles/"));
    await waitFor(() => expect(result.current.pageSuivante).toBe(2));

    act(() => result.current.voirPlus());
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1, 2]));

    act(() => result.current.recharger());
    await waitFor(() => expect(ids(result.current.elements)).toEqual([9, 1]));
    expect(adressesAppelees().at(-1)).toBe(`${BASE}/articles/?page=1`);
  });

  it("ajoute page=<n> à une adresse qui porte déjà une requête, sans doubler le « ? »", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), `${BASE}/articles/?q=a&page=2`))
      .mockResolvedValueOnce(reponsePage(elementsDe(2)));
    const { result } = renderHook(() =>
      useListePaginee<Element>("/articles/?q=a&category=b"),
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
    const rendu = renderHook(() => useListePaginee<Element>("/articles/"));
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
      .mockResolvedValueOnce(reponsePage(elementsDe(2, 3)));
    const { result } = renderHook(() => useListePaginee<Element>("/articles/"));
    await waitFor(() => expect(result.current.pageSuivante).toBe(2));

    act(() => result.current.ajouter({ id: 2 }));
    expect(ids(result.current.elements)).toEqual([1, 2]);

    act(() => result.current.voirPlus());
    await waitFor(() => expect(result.current.pageSuivante).toBeNull());
    expect(ids(result.current.elements)).toEqual([1, 2, 3]);
  });

  it("garde un élément ajouté avant l'arrivée de la première page, sans doublon", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValueOnce(promesse);
    const { result } = renderHook(() => useListePaginee<Element>("/articles/"));

    act(() => result.current.ajouter({ id: 2 }));
    expect(ids(result.current.elements)).toEqual([2]);

    await act(async () => {
      livrer(reponsePage(elementsDe(1, 2)));
    });
    expect(ids(result.current.elements)).toEqual([1, 2]);
  });

  it("vide les éléments ajoutés sur recharger() et à un changement d'adresse", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1)))
      .mockResolvedValueOnce(reponsePage(elementsDe(1)))
      .mockResolvedValueOnce(reponsePage(elementsDe(5)));
    const { result, rerender } = renderHook(
      ({ url }) => useListePaginee<Element>(url),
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
});
