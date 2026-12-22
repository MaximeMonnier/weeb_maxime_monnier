import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiFetch } from "./api";
import { subscribeToTokens } from "./tokens";
import { JETONS_VALIDES, jetonFactice } from "../test/jetons";
import {
  appelReseau,
  BASE,
  couperLeReseau,
  dernierAppel,
  reponse,
  retablirLeReseau,
} from "../test/reseau";

const ACCES_PERIME = jetonFactice({ jti: "acces-perime", expireDans: -1000 });

beforeEach(couperLeReseau);

afterEach(() => {
  retablirLeReseau();
  localStorage.clear();
});

describe("apiFetch : requête envoyée", () => {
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

describe("apiFetch : jeton d'accès", () => {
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

describe("apiFetch : lecture de la réponse", () => {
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

describe("apiFetch : refus de l'API", () => {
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
