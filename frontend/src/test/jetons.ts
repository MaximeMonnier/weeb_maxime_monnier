import type { Jetons } from "../lib/tokens";

const UNE_HEURE = 3_600_000;

function base64url(objet: object): string {
  return btoa(JSON.stringify(objet)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const enSecondes = (decalage: number) => Math.floor((Date.now() + decalage) / 1000);

// Un JWT non signé : le front ne lit que `exp` et `iat` (voir `sessionOuverte`).
// Durées en millisecondes depuis maintenant : `expireDans` négatif pour un jeton périmé, `emisDans`
// négatif pour un serveur en retard sur le poste ; `jti` distingue deux jetons posés dans la même seconde.
export function jetonFactice({
  expireDans = UNE_HEURE,
  emisDans = 0,
  jti = "",
}: { expireDans?: number; emisDans?: number; jti?: string } = {}): string {
  const charge = { exp: enSecondes(expireDans), iat: enSecondes(emisDans), jti };
  return `${base64url({ alg: "none", typ: "JWT" })}.${base64url(charge)}.`;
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
