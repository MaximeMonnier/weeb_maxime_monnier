// Les listes lues, par entrée d'historique : rendues d'un bloc au retour arrière, elles laissent
// au navigateur la hauteur qu'il faut pour replacer l'écran.
const listes = new Map<string, unknown>();

const cleDe = (entree: string, url: string) => `${entree} ${url}`;

export function retenirLaListe(entree: string, url: string, liste: unknown): void {
  listes.set(cleDe(entree, url), liste);
}

export function listeRetenue<T>(entree: string, url: string): T | undefined {
  return listes.get(cleDe(entree, url)) as T | undefined;
}

// Un article écrit ou supprimé les périme ; une session fermée y laisserait les brouillons du membre.
export function oublierLesListes(): void {
  listes.clear();
}
