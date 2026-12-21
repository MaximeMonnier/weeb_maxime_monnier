import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiFetch } from "./api";
import { subscribeToTokens, type Jetons } from "./tokens";
import { JETONS_RENOUVELES, JETONS_VALIDES, jetonFactice } from "../test/jetons";
import {
  appelReseau,
  couperLeReseau,
  dernierAppel,
  reponse,
  retablirLeReseau,
} from "../test/reseau";

const BASE = import.meta.env.VITE_API_URL;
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

describe("apiFetch — requête envoyée", () => {
  it("préfixe le chemin par VITE_API_URL", async () => {
    appelReseau.mockResolvedValue(reponse(200, []));

    await apiFetch("/articles/");

    expect(dernierAppel().url).toBe(`${BASE}/articles/`);
  });

  it("pose le JSON sans que l'appelant ait à le redire", async () => {
    appelReseau.mockResolvedValue(reponse(200, {}));

    await apiFetch("/contact/", { method: "POST", body: "{}" });

    expect(dernierAppel().entetes["Content-Type"]).toBe("application/json");
  });

  it("laisse au navigateur le Content-Type d'un FormData", async () => {
    appelReseau.mockResolvedValue(reponse(201, {}));
    const corps = new FormData();

    await apiFetch("/articles/", { method: "POST", body: corps });

    expect(dernierAppel().entetes).not.toHaveProperty("Content-Type");
    expect(dernierAppel().options.body).toBe(corps);
  });

  it("relaie la méthode et le corps que l'appelant donne", async () => {
    appelReseau.mockResolvedValue(reponse(201, {}));

    await apiFetch("/contact/", { method: "POST", body: '{"nom":"Ada"}' });

    expect(dernierAppel().options).toMatchObject({
      method: "POST",
      body: '{"nom":"Ada"}',
    });
  });
});

describe("apiFetch — jeton d'accès", () => {
  it("pose le Bearer quand une session est ouverte", async () => {
    localStorage.setItem("access", JETONS_VALIDES.access);
    localStorage.setItem("refresh", JETONS_VALIDES.refresh);
    appelReseau.mockResolvedValue(reponse(201, {}));

    await apiFetch("/articles/", { method: "POST", body: "{}" });

    expect(dernierAppel().entetes.Authorization).toBe(`Bearer ${JETONS_VALIDES.access}`);
  });

  it.each([
    ["périmé", jetonFactice({ expireDans: -1000 })],
    ["absent", null],
  ])("n'en pose aucun quand le refresh est %s, sans tenter de renouvellement", async (_, refresh) => {
    localStorage.setItem("access", ACCES_PERIME);
    if (refresh) localStorage.setItem("refresh", refresh);
    appelReseau.mockResolvedValue(reponse(200, []));

    await apiFetch("/articles/");

    expect(appelReseau).toHaveBeenCalledTimes(1);
    expect(dernierAppel().entetes.Authorization).toBeUndefined();
  });

  // Sans avis, le menu montrerait « Se déconnecter » jusqu'à son prochain rendu.
  it("prévient les abonnés d'une session expirée en cours de visite, sans effacer les jetons", async () => {
    const perime = jetonFactice({ expireDans: -1000 });
    localStorage.setItem("access", ACCES_PERIME);
    localStorage.setItem("refresh", perime);
    appelReseau.mockResolvedValue(reponse(200, []));
    const abonne = vi.fn();
    const desabonner = subscribeToTokens(abonne);

    await apiFetch("/articles/");
    desabonner();

    expect(abonne).toHaveBeenCalled();
    expect(localStorage.getItem("refresh")).toBe(perime);
  });

  it("n'en pose aucun quand personne n'est connecté", async () => {
    appelReseau.mockResolvedValue(reponse(200, []));

    await apiFetch("/articles/");

    expect(dernierAppel().entetes.Authorization).toBeUndefined();
  });

  // DRF authentifie avant les permissions : un jeton périmé ferait répondre 401.
  it.each(["/auth/register/", "/auth/password-reset/", "/auth/login/"])(
    "l'omet sur %s, même avec un jeton en localStorage",
    async (chemin) => {
      localStorage.setItem("access", ACCES_PERIME);
      localStorage.setItem("refresh", JETONS_VALIDES.refresh);
      appelReseau.mockResolvedValue(reponse(200, {}));

      await apiFetch(chemin, { method: "POST", body: "{}" });

      expect(dernierAppel().entetes.Authorization).toBeUndefined();
    },
  );
});

describe("apiFetch — jeton d'accès expiré", () => {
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

  // StrictMode lance deux fois les effets de /blog.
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
});

describe("apiFetch — lecture de la réponse", () => {
  it("rend le corps analysé sur un succès", async () => {
    appelReseau.mockResolvedValue(reponse(200, [{ id: 1, title: "Titre" }]));

    await expect(apiFetch("/articles/")).resolves.toEqual([
      { id: 1, title: "Titre" },
    ]);
  });

  it("rend null sur un 204 sans lire le corps, qui est vide", async () => {
    const sansContenu = reponse(204);
    appelReseau.mockResolvedValue(sansContenu);

    const rendu = await apiFetch("/articles/1/", { method: "DELETE" });

    expect(rendu).toBeNull();
    expect(sansContenu.json).not.toHaveBeenCalled();
  });
});

describe("apiFetch — refus de l'API", () => {
  it("lève le statut et le corps, matière première d'apiErrors", async () => {
    appelReseau.mockResolvedValue(
      reponse(400, { email: ["Cette adresse est déjà utilisée."] }),
    );

    await expect(apiFetch("/auth/register/", { method: "POST" })).rejects.toEqual({
      status: 400,
      data: { email: ["Cette adresse est déjà utilisée."] },
    });
  });

  // Une page d'erreur du proxy n'est pas du JSON.
  it("laisse un corps illisible donner un data vide, jamais une autre erreur", async () => {
    appelReseau.mockResolvedValue({
      ok: false,
      status: 502,
      json: vi.fn(() => Promise.reject(new SyntaxError("Unexpected token <"))),
    });

    await expect(apiFetch("/articles/")).rejects.toEqual({
      status: 502,
      data: {},
    });
  });
});
