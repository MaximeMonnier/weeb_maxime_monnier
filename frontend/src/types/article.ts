export const STATUTS_ARTICLE = ["draft", "published"] as const;

export type StatutArticle = (typeof STATUTS_ARTICLE)[number];

export type Categorie = {
  name: string;
  slug: string;
};

// Dans le formulaire : `null` laisse l'image de l'article telle quelle, `"retiree"` l'efface.
export type ChoixDeCouverture = { fichier: File; apercu: string } | "retiree" | null;

export type Article = {
  id: number;
  title: string;
  content: string;
  cover: string | null;
  author: string;
  is_author: boolean;
  status: StatutArticle;
  categories: Categorie[];
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

type ChampsDeListe =
  | "id"
  | "title"
  | "cover"
  | "author"
  | "status"
  | "categories"
  | "created_at";

export type ArticleListItem = Pick<Article, ChampsDeListe> & {
  excerpt: string;
  excerpt_truncated: boolean;
};
