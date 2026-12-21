import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../../../lib/api";
import type { Categorie } from "../../../types/article";

// `null` tant que la lecture est en cours ; un échec rend `[]` : la page vit sans catégories.
// `Infinity` : lue une fois, la liste ne se relit pas tant que le cache la garde (5 minutes après le dernier lecteur).
export function useCategories(): Categorie[] | null {
  const { data, isError } = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiFetch<Categorie[]>("/categories/"),
    staleTime: Infinity,
  });

  if (isError) return [];
  return data ?? null;
}
