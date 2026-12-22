import { expect, vi } from "vitest";

import { queryClient } from "../lib/queryClient";

export const BASE = import.meta.env.VITE_API_URL;

// Coupé à `fetch` et non à `apiFetch` : le test traverse la vraie chaîne.
export const appelReseau = vi.fn();

const FETCH_ORIGINAL = globalThis.fetch;

export function couperLeReseau() {
  appelReseau.mockReset();
  // La première entrée d'un `MemoryRouter` a toujours la même clé : un cas rendrait la liste du précédent.
  queryClient.clear();
  globalThis.fetch = appelReseau as unknown as typeof fetch;
}

export function retablirLeReseau() {
  globalThis.fetch = FETCH_ORIGINAL;
}

// Les catégories ont leur propre double : les réponses des autres appels restent dans l'ordre de `appelReseau`.
export const appelCategories = vi.fn();

// Ce qu'affiche `apiErrors` pour une panne : en dur, pour ne pas recopier le code testé.
export const SERVEUR_INJOIGNABLE =
  "Le serveur est injoignable. Vérifiez votre connexion, puis réessayez.";
export const SERVICE_INDISPONIBLE =
  "Le service est momentanément indisponible. Réessayez dans un instant.";

export const PAGE_VIDE = { count: 0, next: null, previous: null, results: [] };

export function reponsePage(results: unknown[], next: string | null = null) {
  return reponse(200, { count: results.length, next, previous: null, results });
}

// Une réponse du réseau retenue : `livrer` la rend à qui l'attend.
export function reponseDifferee() {
  let livrer: (valeur: unknown) => void = () => {};
  const promesse = new Promise<unknown>((resoudre) => {
    livrer = resoudre;
  });
  return { promesse, livrer };
}

// Les commentaires d'un article ont aussi leur propre double.
export const appelCommentaires = vi.fn();

// Vides par défaut : un cas qui veut des catégories ou des commentaires les pose après.
export function repondreSelonLAdresse() {
  appelCategories.mockReset();
  appelCategories.mockResolvedValue(reponse(200, []));
  appelCommentaires.mockReset();
  appelCommentaires.mockResolvedValue(reponse(200, PAGE_VIDE));
  globalThis.fetch = ((url: string, options?: RequestInit) => {
    if (url.endsWith("/categories/")) return appelCategories(url, options);
    // La liste seule, `?page=` compris : le PATCH de `/comments/<id>/` reste à `appelReseau`.
    if (/\/articles\/\d+\/comments\//.test(url)) return appelCommentaires(url, options);
    return appelReseau(url, options);
  }) as unknown as typeof fetch;
}

export function reponse(status: number, corps: unknown = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn(async () => corps),
  };
}


// En-têtes hors de `requeteEnvoyee()` : des tests comparent son objet entier.
export function dernierAppel() {
  const [url, options] = appelReseau.mock.calls.at(-1) as [string, RequestInit];
  return { url, options, entetes: options.headers as Record<string, string> };
}

export function requeteEnvoyee() {
  const { url, options } = dernierAppel();
  return {
    url,
    methode: options.method,
    corps: JSON.parse(options.body as string) as unknown,
  };
}

export function champsMultipart() {
  const { options } = dernierAppel();
  expect(options.body).toBeInstanceOf(FormData);
  return Object.fromEntries(options.body as FormData);
}
