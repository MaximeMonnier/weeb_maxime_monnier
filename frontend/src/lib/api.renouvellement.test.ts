import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiFetch } from "./api";
import type { Jetons } from "./tokens";
import { JETONS_RENOUVELES, JETONS_VALIDES, jetonFactice } from "../test/jetons";
import {
  appelReseau,
  BASE,
  couperLeReseau,
  dernierAppel,
  reponse,
  retablirLeReseau,
} from "../test/reseau";

const ACCES_PERIME = jetonFactice({ jti: "acces-perime", expireDans: -1000 });
const AUTRE_ONGLET: Jetons = {
  access: jetonFactice({ jti: "acces-autre-onglet" }),
  refresh: jetonFactice({ jti: "autre-onglet" }),
};

beforeEach(couperLeReseau);

afterEach(() => {
  vi.useRealTimers();
  retablirLeReseau();
  localStorage.clear();
  Reflect.deleteProperty(navigator, "locks");
});

describe("apiFetch : jeton d'accès expiré", () => {
  const RENOUVELLEMENT = `${BASE}/auth/login/refresh/`;

  function appelsA(url: string) {
    return appelReseau.mock.calls.filter(([adresse]) => adresse === url);
  }

  beforeEach(() => {
    localStorage.setItem("access", ACCES_PERIME);
    localStorage.setItem("refresh", JETONS_VALIDES.refresh);
  });

  it("rejoue la requête avec le jeton neuf et rend son corps", async () => {
    appelReseau
      .mockResolvedValueOnce(reponse(401))
      .mockResolvedValueOnce(reponse(200, JETONS_RENOUVELES))
      .mockResolvedValueOnce(reponse(201, { id: 7 }));

    await expect(
      apiFetch("/articles/", { method: "POST", body: "{}" }),
    ).resolves.toEqual({ id: 7 });

    expect(dernierAppel().url).toBe(`${BASE}/articles/`);
    expect(dernierAppel().entetes.Authorization).toBe(`Bearer ${JETONS_RENOUVELES.access}`);
    expect(dernierAppel().options).toMatchObject({ method: "POST", body: "{}" });
  });

  // L'ancien refresh part en liste noire : le garder couperait la session.
  it("stocke les deux jetons rendus par login/refresh/", async () => {
    appelReseau
      .mockResolvedValueOnce(reponse(401))
      .mockResolvedValueOnce(reponse(200, JETONS_RENOUVELES))
      .mockResolvedValueOnce(reponse(200, []));

    await apiFetch("/articles/");

    const [, options] = appelsA(RENOUVELLEMENT)[0] as [string, RequestInit];
    expect(options).toMatchObject({
      method: "POST",
      body: JSON.stringify({ refresh: JETONS_VALIDES.refresh }),
    });
    expect(localStorage.getItem("access")).toBe(JETONS_RENOUVELES.access);
    expect(localStorage.getItem("refresh")).toBe(JETONS_RENOUVELES.refresh);
  });

  // Deux lectures de la même page peuvent partir ensemble avec un jeton périmé.
  it("ne renouvelle qu'une fois pour deux 401 simultanés", async () => {
    appelReseau.mockImplementation(async (url: string, options: RequestInit) => {
      if (url === RENOUVELLEMENT) return reponse(200, JETONS_RENOUVELES);
      const entetes = options.headers as Record<string, string>;
      return entetes.Authorization === `Bearer ${ACCES_PERIME}`
        ? reponse(401)
        : reponse(200, []);
    });

    await Promise.all([apiFetch("/articles/"), apiFetch("/articles/")]);

    expect(appelsA(RENOUVELLEMENT)).toHaveLength(1);
  });

  it("ne renouvelle rien sur un 401 de /auth/login/", async () => {
    appelReseau.mockResolvedValue(reponse(401));

    await expect(
      apiFetch("/auth/login/", { method: "POST", body: "{}" }),
    ).rejects.toMatchObject({ status: 401 });

    expect(appelReseau).toHaveBeenCalledTimes(1);
  });

  it("lève le 401 de la requête rejouée sans renouveler une seconde fois", async () => {
    appelReseau
      .mockResolvedValueOnce(reponse(401))
      .mockResolvedValueOnce(reponse(200, JETONS_RENOUVELES))
      .mockResolvedValueOnce(reponse(401));

    await expect(apiFetch("/articles/")).rejects.toMatchObject({ status: 401 });

    expect(appelReseau).toHaveBeenCalledTimes(3);
    expect(appelsA(RENOUVELLEMENT)).toHaveLength(1);
  });

  it("efface les jetons sur un renouvellement refusé et rejoue sans Authorization", async () => {
    appelReseau
      .mockResolvedValueOnce(reponse(401))
      .mockResolvedValueOnce(reponse(401))
      .mockResolvedValueOnce(reponse(200, [{ id: 1 }]));

    await expect(apiFetch("/articles/")).resolves.toEqual([{ id: 1 }]);

    expect(dernierAppel().url).toBe(`${BASE}/articles/`);
    expect(dernierAppel().entetes.Authorization).toBeUndefined();
    expect(localStorage.getItem("access")).toBeNull();
    expect(localStorage.getItem("refresh")).toBeNull();
  });

  it("rejoue sans Authorization quand le refresh a disparu pendant l'envoi", async () => {
    appelReseau
      .mockImplementationOnce(async () => {
        localStorage.removeItem("refresh");
        return reponse(401);
      })
      .mockResolvedValueOnce(reponse(200, []));

    await apiFetch("/articles/");

    expect(appelsA(RENOUVELLEMENT)).toHaveLength(0);
    expect(dernierAppel().entetes.Authorization).toBeUndefined();
    expect(localStorage.getItem("access")).toBeNull();
  });

  it.each([
    [
      "réseau coupé",
      () => Promise.reject(new TypeError("Failed to fetch")),
      new TypeError("Failed to fetch"),
    ],
    ["502 du proxy", () => Promise.resolve(reponse(502)), { status: 502, data: {} }],
  ])("lève la panne du renouvellement et garde les jetons : %s", async (_, panne, attendue) => {
    appelReseau
      .mockResolvedValueOnce(reponse(401, { detail: "Jeton expiré" }))
      .mockImplementationOnce(panne);

    await expect(apiFetch("/articles/")).rejects.toEqual(attendue);

    expect(appelReseau).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem("access")).toBe(ACCES_PERIME);
    expect(localStorage.getItem("refresh")).toBe(JETONS_VALIDES.refresh);
  });

  // Un abandon est une panne : comme un réseau coupé, il garde les jetons et remonte.
  it("abandonne le renouvellement après 10 s", async () => {
    vi.useFakeTimers();
    appelReseau
      .mockResolvedValueOnce(reponse(401))
      .mockImplementationOnce(
        (_url: string, options: RequestInit) =>
          new Promise((_resoudre, rejeter) => {
            options.signal?.addEventListener("abort", () =>
              rejeter(new DOMException("Délai dépassé", "AbortError")),
            );
          }),
      );

    const appel = apiFetch("/articles/");
    const rejet = expect(appel).rejects.toMatchObject({ name: "AbortError" });
    let tranche = false;
    void appel.catch(() => {}).finally(() => (tranche = true));
    await vi.advanceTimersByTimeAsync(9_999);
    expect(tranche).toBe(false);
    expect(appelReseau).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(1);

    await rejet;
    expect(localStorage.getItem("refresh")).toBe(JETONS_VALIDES.refresh);
  });

  it("attend l'onglet qui renouvelle et reprend ses jetons", async () => {
    // Doublure du verrou : l'autre onglet renouvelle avant de rendre la main.
    const verrou = vi.fn(async (_nom: string, tache: () => Promise<unknown>) => {
      localStorage.setItem("access", AUTRE_ONGLET.access);
      localStorage.setItem("refresh", AUTRE_ONGLET.refresh);
      return tache();
    });
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: { request: verrou },
    });
    appelReseau
      .mockResolvedValueOnce(reponse(401))
      .mockResolvedValueOnce(reponse(200, []));

    await apiFetch("/articles/");

    expect(verrou).toHaveBeenCalledWith("renouvellement-des-jetons", expect.any(Function));
    expect(appelsA(RENOUVELLEMENT)).toHaveLength(0);
    expect(dernierAppel().entetes.Authorization).toBe(`Bearer ${AUTRE_ONGLET.access}`);
  });

  it("garde les jetons qu'un autre onglet vient de ranger malgré le refus", async () => {
    appelReseau
      .mockResolvedValueOnce(reponse(401))
      .mockImplementationOnce(async () => {
        localStorage.setItem("access", AUTRE_ONGLET.access);
        localStorage.setItem("refresh", AUTRE_ONGLET.refresh);
        return reponse(401);
      })
      .mockResolvedValueOnce(reponse(200, []));

    await apiFetch("/articles/");

    expect(dernierAppel().entetes.Authorization).toBe(`Bearer ${AUTRE_ONGLET.access}`);
    expect(localStorage.getItem("refresh")).toBe(AUTRE_ONGLET.refresh);
  });

  it("rejoue sans Authorization plutôt qu'avec le jeton d'un autre membre", async () => {
    const autreMembre: Jetons = {
      access: jetonFactice({ membre: "2", jti: "acces-membre-2" }),
      refresh: jetonFactice({ membre: "2", jti: "refresh-membre-2" }),
    };
    appelReseau
      .mockImplementationOnce(async () => {
        localStorage.setItem("access", autreMembre.access);
        localStorage.setItem("refresh", autreMembre.refresh);
        return reponse(401);
      })
      .mockResolvedValueOnce(reponse(401));

    await expect(
      apiFetch("/articles/1/comments/", { method: "POST", body: "{}" }),
    ).rejects.toMatchObject({ status: 401 });

    expect(dernierAppel().entetes.Authorization).toBeUndefined();
    expect(appelsA(RENOUVELLEMENT)).toHaveLength(0);
    expect(localStorage.getItem("access")).toBe(autreMembre.access);
    expect(localStorage.getItem("refresh")).toBe(autreMembre.refresh);
  });
});
