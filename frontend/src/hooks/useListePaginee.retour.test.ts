import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, waitFor } from "@testing-library/react";

import { useListePaginee } from "./useListePaginee";
import { invaliderLesListes, oublierLaSession } from "../lib/queryClient";
import { clearTokens } from "../lib/tokens";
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

describe("useListePaginee — retour arrière", () => {
  const liste = (url: string, entree: string) =>
    rendreLeHook((props) => useListePaginee<ElementDeListe>(props.url, props.entree), {
      initialProps: { url, entree },
    });

  it("rend du cache la liste de son entrée d'historique, pages suivantes comprises, et peut la continuer", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), `${BASE}/articles/?page=2`))
      .mockResolvedValueOnce(reponsePage(elementsDe(2), `${BASE}/articles/?page=3`))
      .mockResolvedValueOnce(reponsePage(elementsDe(5)))
      .mockResolvedValueOnce(reponsePage(elementsDe(3)));
    const { result, rerender } = liste("/articles/", "a");
    await waitFor(() => expect(result.current.pageSuivante).toBe(2));
    act(() => result.current.voirPlus());
    await waitFor(() => expect(result.current.pageSuivante).toBe(3));
    rerender({ url: "/articles/?q=x", entree: "b" });
    await waitFor(() => expect(ids(result.current.elements)).toEqual([5]));

    rerender({ url: "/articles/", entree: "a" });

    expect(ids(result.current.elements)).toEqual([1, 2]);
    expect(result.current.chargement).toBe(false);
    expect(appelReseau).toHaveBeenCalledTimes(3);

    act(() => result.current.voirPlus());
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1, 2, 3]));
  });

  it("relit l'API pour une autre entrée, et après une session fermée", async () => {
    appelReseau.mockImplementation(async () => reponsePage(elementsDe(1)));
    for (const entree of ["a", "b", "a"]) {
      const { result, unmount } = liste("/articles/mine/", entree);
      await waitFor(() => expect(ids(result.current.elements)).toEqual([1]));
      unmount();
      if (entree === "b") clearTokens();
    }

    expect(appelReseau).toHaveBeenCalledTimes(3);
  });

  it("relit l'API à la même adresse sous une autre entrée, et ignore la page tardive de la quittée", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), `${BASE}/articles/?page=2`))
      .mockResolvedValueOnce(reponsePage(elementsDe(2, 1), `${BASE}/articles/?page=2`))
      .mockReturnValueOnce(promesse);
    const { result, rerender } = liste("/articles/", "a");
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1]));

    rerender({ url: "/articles/", entree: "b" });
    await waitFor(() => expect(ids(result.current.elements)).toEqual([2, 1]));

    act(() => result.current.voirPlus());
    rerender({ url: "/articles/", entree: "a" });
    await act(async () => livrer(reponsePage(elementsDe(7))));
    expect(ids(result.current.elements)).toEqual([1]);
  });

  it("ne garde rien d'une liste sans entrée d'historique", async () => {
    appelReseau.mockImplementation(async () => reponsePage(elementsDe(1)));
    const premiere = rendreLeHook(() => useListePaginee<ElementDeListe>("/articles/"));
    await waitFor(() => expect(ids(premiere.result.current.elements)).toEqual([1]));
    premiere.unmount();
    // Le cache d'une requête sans lecteur s'efface au tour suivant.
    await act(() => new Promise((suite) => setTimeout(suite, 0)));

    const { result } = rendreLeHook(() => useListePaginee<ElementDeListe>("/articles/"));

    expect(result.current.elements).toBeNull();
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1]));
    expect(appelReseau).toHaveBeenCalledTimes(2);
  });

  it("ne garde pas une liste demandée avant l'oubli et arrivée après", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau
      .mockReturnValueOnce(promesse)
      .mockResolvedValueOnce(reponsePage(elementsDe(2)));
    const premiere = liste("/articles/", "a");
    oublierLaSession();
    await act(async () => livrer(reponsePage(elementsDe(1))));
    await waitFor(() => expect(ids(premiere.result.current.elements)).toEqual([2]));
    premiere.unmount();

    const { result } = liste("/articles/", "a");

    expect(ids(result.current.elements)).toEqual([2]);
    expect(appelReseau).toHaveBeenCalledTimes(2);
  });

  it("relit la liste affichée à un oubli, et lui garde ses ajouts d'après", async () => {
    appelReseau.mockImplementation(async () => reponsePage(elementsDe(1)));
    const { result } = liste("/articles/", "a");
    await waitFor(() => expect(ids(result.current.elements)).toEqual([1]));

    // Aucun rendu entre l'oubli et l'ajout : la liste doit suivre son cache sans lui.
    act(() => oublierLaSession());
    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.chargement).toBe(false));
    act(() => result.current.ajouter({ id: 9 }));

    await waitFor(() => expect(ids(result.current.elements)).toEqual([1, 9]));
  });

  it("repart de la page 1 au retour arrière sur une entrée que l'écriture d'un article a périmée", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), `${BASE}/articles/?page=2`))
      .mockResolvedValueOnce(reponsePage(elementsDe(2)))
      .mockResolvedValueOnce(reponsePage(elementsDe(3)));
    const premiere = liste("/articles/", "a");
    await waitFor(() => expect(premiere.result.current.pageSuivante).toBe(2));
    act(() => premiere.result.current.voirPlus());
    await waitFor(() => expect(ids(premiere.result.current.elements)).toEqual([1, 2]));
    premiere.unmount();

    invaliderLesListes();
    const { result } = liste("/articles/", "a");

    expect(result.current.elements).toBeNull();
    await waitFor(() => expect(ids(result.current.elements)).toEqual([3]));
    expect(appelReseau).toHaveBeenCalledTimes(3);
    expect(adressesAppelees().at(-1)).toBe(`${BASE}/articles/?page=1`);
  });

  it("ne garde pas une page arrivée après l'écriture d'un article", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), `${BASE}/articles/?page=2`))
      .mockReturnValueOnce(promesse)
      .mockResolvedValueOnce(reponsePage(elementsDe(3)));
    const premiere = liste("/articles/", "a");
    await waitFor(() => expect(premiere.result.current.pageSuivante).toBe(2));
    act(() => premiere.result.current.voirPlus());
    premiere.unmount();
    invaliderLesListes();
    await act(async () => livrer(reponsePage(elementsDe(2))));

    const { result } = liste("/articles/", "a");

    expect(result.current.elements).toBeNull();
    await waitFor(() => expect(ids(result.current.elements)).toEqual([3]));
    expect(appelReseau).toHaveBeenCalledTimes(3);
  });

  it("ne rend pas au retour arrière le message d'un « voir plus » en panne", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), `${BASE}/articles/?page=2`))
      .mockResolvedValueOnce(reponse(500))
      .mockResolvedValueOnce(reponsePage(elementsDe(1), `${BASE}/articles/?page=2`));
    const premiere = liste("/articles/", "a");
    await waitFor(() => expect(premiere.result.current.pageSuivante).toBe(2));
    act(() => premiere.result.current.voirPlus());
    await waitFor(() => expect(premiere.result.current.erreur).not.toBeNull());
    premiere.unmount();

    const { result } = liste("/articles/", "a");

    await waitFor(() => expect(result.current.erreur).toBeNull());
    expect(ids(result.current.elements)).toEqual([1]);
    expect(appelReseau).toHaveBeenCalledTimes(3);
  });

  it("garde en cache la page arrivée après le départ de son lecteur", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage(elementsDe(1), `${BASE}/articles/?page=2`))
      .mockReturnValueOnce(promesse);
    const premiere = liste("/articles/", "a");
    await waitFor(() => expect(premiere.result.current.pageSuivante).toBe(2));
    act(() => premiere.result.current.voirPlus());
    premiere.unmount();
    await act(async () => livrer(reponsePage(elementsDe(2))));

    const { result } = liste("/articles/", "a");

    expect(ids(result.current.elements)).toEqual([1, 2]);
    expect(result.current.chargement).toBe(false);
    expect(appelReseau).toHaveBeenCalledTimes(2);
  });
});
