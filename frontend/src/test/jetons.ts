import type { Jetons } from "../lib/tokens";

const UNE_HEURE = 3_600_000;

function base64url(objet: object): string {
  return btoa(JSON.stringify(objet)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Un JWT non signé : le front ne lit que `exp`, la signature est l'affaire du serveur.
// `expireDans` en millisecondes, négatif pour un jeton périmé ; `jti` distingue deux jetons posés dans la même seconde.
export function jetonFactice({
  expireDans = UNE_HEURE,
  jti = "",
}: { expireDans?: number; jti?: string } = {}): string {
  const exp = Math.floor((Date.now() + expireDans) / 1000);
  return `${base64url({ alg: "none", typ: "JWT" })}.${base64url({ exp, jti })}.`;
}

export const JETONS_VALIDES: Jetons = {
  access: jetonFactice({ jti: "acces" }),
  refresh: jetonFactice({ jti: "refresh" }),
};

// Ce que l'API rend à un renouvellement : distincts de JETONS_VALIDES.
export const JETONS_RENOUVELES: Jetons = {
  access: jetonFactice({ jti: "acces-neuf" }),
  refresh: jetonFactice({ jti: "refresh-neuf" }),
};
