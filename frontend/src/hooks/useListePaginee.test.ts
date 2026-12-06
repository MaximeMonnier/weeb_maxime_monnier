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
