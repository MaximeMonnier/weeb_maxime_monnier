import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../../lib/api";
import type { Categorie } from "../../../types/article";

// `null` tant que la lecture est en cours ; un échec rend `[]` : la page vit sans catégories.
// `Infinity` : la liste, lue une fois, ne se relit plus de la session.
export function useCategories(): Categorie[] | null {
  const { data, isError } = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiFetch<Categorie[]>("/categories/"),
    staleTime: Infinity,
  });

  if (isError) return [];
  return data ?? null;
}
