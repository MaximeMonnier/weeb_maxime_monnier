import type { Commentaire } from "../types/commentaire";

export function commentaire(surcharge: Partial<Commentaire> = {}): Commentaire {
  return {
    id: 1,
    content: "Un avis.",
    author: "Jean Dupont",
    created_at: "2026-09-01T10:00:00Z",
    ...surcharge,
  };
}
