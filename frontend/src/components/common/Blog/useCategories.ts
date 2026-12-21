import { useEffect, useState } from "react";
import { apiFetch } from "../../../lib/api";
import type { Categorie } from "../../../types/article";

// `null` tant que la lecture est en cours ; un échec rend `[]` : la page vit sans catégories.
export function useCategories(): Categorie[] | null {
  const [categories, setCategories] = useState<Categorie[] | null>(null);

  useEffect(() => {
    let demonte = false;
    apiFetch<Categorie[]>("/categories/")
      .then((lues) => {
        if (!demonte) setCategories(lues);
      })
      .catch(() => {
        if (!demonte) setCategories([]);
      });
    return () => {
      demonte = true;
    };
  }, []);

  return categories;
}
