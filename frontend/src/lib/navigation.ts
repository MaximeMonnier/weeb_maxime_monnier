import type { NavItem } from "../types/navigation";

// Chemins sans libellé partagé (chaque lecteur nomme le sien) ; `navigation.test.ts` vérifie que chacun existe dans ROUTES.
export const CHEMINS = {
  accueil: "/",
  motDePasseOublie: "/forgot-password",
  changementDeMotDePasse: "/change-password",
  suppressionDuCompte: "/delete-account",
  conditions: "/terms",
  confidentialite: "/privacy",
  article: (id: number) => `/articles/${id}`,
} as const;

// Partagés par l'en-tête, le menu mobile et le pied de page : recopiés, ils divergent.
export const LIEN_BLOG: NavItem = {
  to: "/blog",
  label: "Blog",
};

export const LIEN_A_PROPOS: NavItem = {
  to: "/about",
  label: "À propos de nous",
};

export const LIEN_CONTACT: NavItem = {
  to: "/contact",
  label: "Contact",
};

export const LIEN_CONNEXION: NavItem = {
  to: "/login",
  label: "Se connecter",
};

export const LIEN_INSCRIPTION: NavItem = {
  to: "/subscribe",
  label: "Nous rejoindre",
};
