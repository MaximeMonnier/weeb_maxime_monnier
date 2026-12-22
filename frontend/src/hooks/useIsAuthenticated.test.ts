import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

import { useIsAuthenticated } from "./useIsAuthenticated";
import { cleArticle, cleDeListe, queryClient } from "../lib/queryClient";
import { clearTokens, saveTokens } from "../lib/tokens";
import { JETONS_RENOUVELES, JETONS_VALIDES, jetonFactice } from "../test/jetons";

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

const UN_JOUR = 86_400_000;
const UNE_HEURE = 3_600_000;

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

describe("useIsAuthenticated : premier rendu", () => {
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

describe("useIsAuthenticated : horloge", () => {
  it("passe à déconnecté au rendu qui suit l'expiration du refresh", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    saveTokens(JETONS_VALIDES);
    const { result, rerender } = renderHook(() => useIsAuthenticated());
    expect(result.current).toBe(true);

    vi.setSystemTime(Date.now() + 2 * UNE_HEURE);
    rerender();

    expect(result.current).toBe(false);
  });

  // `exp` est une heure du serveur : un poste qui avance de deux jours le croirait périmé.
  it("reste connecté quand l'horloge du poste avance sur celle du serveur", () => {
    const refresh = jetonFactice({ emisDans: -2 * UN_JOUR, expireDans: -2 * UN_JOUR + UNE_HEURE });
    saveTokens({ access: JETONS_VALIDES.access, refresh });

    const { rendus } = suivreLesRendus();

    expect(rendus).toEqual([true]);
  });
});

describe("useIsAuthenticated : écritures du module", () => {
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
  it("suit un effacement fait dans un autre onglet, et oublie les listes et les articles lus", () => {
    saveTokens(JETONS_VALIDES);
    queryClient.setQueryData(cleDeListe("/articles/mine/", "a"), { pages: [], pageParams: [] });
    queryClient.setQueryData(cleArticle(3), { id: 3, title: "Brouillon d'avant" });
    const { result } = suivreLesRendus();

    localStorage.removeItem("refresh");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "refresh" }));
    });

    expect(result.current).toBe(false);
    expect(queryClient.getQueryData(cleDeListe("/articles/mine/", "a"))).toBeUndefined();
    expect(queryClient.getQueryData(cleArticle(3))).toBeUndefined();
  });

  it("ne vide aucune liste quand un autre onglet renouvelle", () => {
    saveTokens(JETONS_VALIDES);
    queryClient.setQueryData(cleArticle(3), { id: 3 });
    const { result } = suivreLesRendus();

    localStorage.setItem("access", JETONS_RENOUVELES.access);
    localStorage.setItem("refresh", JETONS_RENOUVELES.refresh);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "access" }));
      window.dispatchEvent(new StorageEvent("storage", { key: "refresh" }));
    });

    expect(result.current).toBe(true);
    expect(queryClient.getQueryData(cleArticle(3))).toEqual({ id: 3 });
  });

  it("ignore une clé étrangère", () => {
    queryClient.setQueryData(cleArticle(3), { id: 3 });
    suivreLesRendus();

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "theme" }));
    });

    expect(queryClient.getQueryData(cleArticle(3))).toEqual({ id: 3 });
  });

  it("tient la session pour fermée quand un autre onglet vide tout le stockage", () => {
    saveTokens(JETONS_VALIDES);
    queryClient.setQueryData(cleArticle(3), { id: 3 });
    const { result } = suivreLesRendus();

    localStorage.clear();
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
    });

    expect(result.current).toBe(false);
    expect(queryClient.getQueryData(cleArticle(3))).toBeUndefined();
  });

  it("n'oublie les listes qu'une fois par événement, quel que soit le nombre d'abonnés", () => {
    saveTokens(JETONS_VALIDES);
    const oubli = vi.spyOn(queryClient, "resetQueries");
    suivreLesRendus();
    suivreLesRendus();

    localStorage.setItem("refresh", jetonFactice({ membre: "2" }));
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "refresh" }));
    });

    expect(oubli).toHaveBeenCalledTimes(1);
    oubli.mockRestore();
  });
});
