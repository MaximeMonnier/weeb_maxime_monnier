import type { NavItem } from "../types/navigation";

// Chemins sans libellé partagé (chaque lecteur nomme le sien) ; `navigation.test.ts` vérifie que chacun existe dans ROUTES.
export const CHEMINS = {
  accueil: "/",
  motDePasseOublie: "/forgot-password",
  changementDeMotDePasse: "/change-password",
  suppressionDuCompte: "/delete-account",
  conditions: "/terms",
  confidentialite: "/privacy",
  // Même forme que `location` de backend/articles/sitemaps.py, vérifié par ReglesJumellesTests.
  article: (id: number) => `/articles/${id}`,
} as const;

// Partagés par l'en-tête, le menu mobile ou le pied de page : recopiés, ils divergent.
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

export const LIEN_MES_ARTICLES: NavItem = {
  to: "/mes-articles",
  label: "Mes articles",
};

// Posé par la recherche et la barre des catégories : `MainLayout` laisse alors la page où elle est.
export const ETAT_FILTRE = { filtre: true };

// L'analyseur d'adresses lit `/\x` comme `//x` et retire tabulations et sauts de ligne :
// seule l'origine qu'il calcule dit si le chemin reste sur le site.
function estUnCheminInterne(chemin: string): boolean {
  const { origin } = window.location;
  if (!chemin.startsWith("/")) return false;
  // Sans hôte (`//`), l'analyseur lève au lieu de rendre une origine.
  try {
    return new URL(chemin, origin).origin === origin;
  } catch {
    return false;
  }
}

// Écrit par la page qui renvoie à la connexion, relu par `cheminDOrigine` : une seule clé pour les deux.
export const etatDOrigine = (chemin: string) => ({ depuis: chemin });

export function cheminDOrigine(etat: unknown): string | null {
  if (typeof etat !== "object" || etat === null || !("depuis" in etat)) {
    return null;
  }
  const { depuis } = etat;
  return typeof depuis === "string" && estUnCheminInterne(depuis)
    ? depuis
    : null;
}
