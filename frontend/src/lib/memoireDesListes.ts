// Les listes lues, par entrée d'historique : rendues d'un bloc au retour arrière, elles laissent
// au navigateur la hauteur qu'il faut pour replacer l'écran.
const listes = new Map<string, unknown>();
let version = 0;

const cleDe = (entree: string, url: string) => `${entree} ${url}`;

export function retenirLaListe(entree: string, url: string, liste: unknown): void {
  listes.set(cleDe(entree, url), liste);
}

export function listeRetenue<T>(entree: string, url: string): T | undefined {
  return listes.get(cleDe(entree, url)) as T | undefined;
}

// Change à chaque oubli : une liste demandée avant lui est périmée, même arrivée après.
export function versionDesListes(): number {
  return version;
}

// Un article écrit ou supprimé les périme ; une session fermée y laisserait les brouillons du membre.
export function oublierLesListes(): void {
  version += 1;
  listes.clear();
}
