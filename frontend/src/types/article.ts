export type Article = {
  id: number;
  title: string;
  content: string;
  cover: string | null;
  author: string;
  is_author: boolean;
  created_at: string;
  updated_at: string;
};

type ChampsDeListe = "id" | "title" | "cover" | "author" | "created_at";

export type ArticleListItem = Pick<Article, ChampsDeListe> & {
  excerpt: string;
  excerpt_truncated: boolean;
};
