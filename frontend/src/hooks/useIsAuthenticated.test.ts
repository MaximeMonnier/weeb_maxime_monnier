import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

import { useIsAuthenticated } from "./useIsAuthenticated";
import { CLE_LISTES, queryClient } from "../lib/queryClient";
import { clearTokens, saveTokens } from "../lib/tokens";
import { JETONS_VALIDES, jetonFactice } from "../test/jetons";

// `result.current` ne donne que la dernière valeur : un état corrigé par un effet passerait.
function suivreLesRendus() {
  const rendus: boolean[] = [];
  const { result } = renderHook(() => {
    const connecte = useIsAuthenticated();
    rendus.push(connecte);
    return connecte;
  });
  return { rendus, result };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("useIsAuthenticated — premier rendu", () => {
  it("vaut connecté dès le premier rendu quand un jeton de renouvellement valide est stocké", () => {
    localStorage.setItem("refresh", JETONS_VALIDES.refresh);

    const { rendus } = suivreLesRendus();

    expect(rendus[0]).toBe(true);
  });

  it("vaut déconnecté sans jeton stocké", () => {
    const { rendus } = suivreLesRendus();

    expect(rendus).toEqual([false]);
  });

  it("ne tient pas le seul jeton d'accès pour une session", () => {
    localStorage.setItem("access", JETONS_VALIDES.access);

    const { rendus } = suivreLesRendus();

    expect(rendus).toEqual([false]);
  });

  it("tient pour déconnecté un refresh périmé", () => {
    localStorage.setItem("refresh", jetonFactice({ expireDans: -1000 }));

    const { rendus } = suivreLesRendus();

    expect(rendus).toEqual([false]);
  });

  it("tient pour déconnecté un refresh illisible", () => {
    localStorage.setItem("refresh", "pas.un.jwt");

    const { rendus } = suivreLesRendus();

    expect(rendus).toEqual([false]);
  });
});

describe("useIsAuthenticated — écritures du module", () => {
  it("passe à déconnecté quand le module efface les jetons, sans remonter le composant", () => {
    saveTokens(JETONS_VALIDES);
    const { rendus, result } = suivreLesRendus();

    act(() => clearTokens());

    expect(result.current).toBe(false);
    expect(rendus).toEqual([true, false]);
  });

  it("passe à connecté quand le module enregistre les jetons", () => {
    const { result } = suivreLesRendus();

    act(() => saveTokens(JETONS_VALIDES));

    expect(result.current).toBe(true);
  });

  // `storage` n'est émis que dans les autres onglets : envoyé à la main.
  it("suit un effacement fait dans un autre onglet, et oublie les listes lues", () => {
    saveTokens(JETONS_VALIDES);
    queryClient.setQueryData([...CLE_LISTES, "/articles/mine/", "a"], { pages: [], pageParams: [] });
    const { result } = suivreLesRendus();

    localStorage.removeItem("refresh");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "refresh" }));
    });

    expect(result.current).toBe(false);
    expect(queryClient.getQueryData([...CLE_LISTES, "/articles/mine/", "a"])).toBeUndefined();
  });

  it("n'oublie les listes qu'une fois par événement, quel que soit le nombre d'abonnés", () => {
    const oubli = vi.spyOn(queryClient, "resetQueries");
    suivreLesRendus();
    suivreLesRendus();

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "refresh" }));
    });

    expect(oubli).toHaveBeenCalledTimes(1);
    oubli.mockRestore();
  });
});
