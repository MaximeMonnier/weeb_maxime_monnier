import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { logout } from "./session";
import { saveTokens } from "./tokens";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  retablirLeReseau,
} from "../test/reseau";

const JETONS = { access: "jeton-acces", refresh: "jeton-renouvellement" };

const BASE = import.meta.env.VITE_API_URL;

beforeEach(() => {
  saveTokens(JETONS);
  couperLeReseau();
});

afterEach(() => {
  retablirLeReseau();
  localStorage.clear();
});

describe("logout", () => {
  it("révoque le jeton de renouvellement auprès de l'API, puis efface les deux", async () => {
    appelReseau.mockResolvedValue(reponse(200));

    await logout();

    const [url, options] = appelReseau.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/auth/logout/`);
    expect(options).toMatchObject({
      method: "POST",
      body: JSON.stringify({ refresh: JETONS.refresh }),
    });
    expect(localStorage.getItem("access")).toBeNull();
    expect(localStorage.getItem("refresh")).toBeNull();
  });

  const ECHECS = {
    "le réseau est coupé": () => Promise.reject(new TypeError("Failed to fetch")),
    "l'API refuse": async () => reponse(401),
  };

  it.each(Object.entries(ECHECS))(
    "efface quand même les deux jetons, sans lever, quand %s",
    async (_cas, echec) => {
      appelReseau.mockImplementation(echec);

      await logout();

      expect(localStorage.getItem("access")).toBeNull();
      expect(localStorage.getItem("refresh")).toBeNull();
    },
  );
});
