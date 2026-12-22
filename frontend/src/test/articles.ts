import type { Article, ArticleListItem } from "../types/article";

const CHAMPS_COMMUNS = {
  id: 1,
  title: "Premier article",
  cover: null,
  author: "Jean Dupont",
  status: "published",
  categories: [],
  created_at: "2026-09-01T10:00:00Z",
} satisfies Partial<Article>;

export const ARTICLE: Article = {
  ...CHAMPS_COMMUNS,
  content: "Le texte entier de l'article.",
  is_author: false,
  published_at: "2026-09-01T10:00:00Z",
  updated_at: "2026-09-01T10:00:00Z",
};

export const ARTICLE_DE_L_AUTEUR: Article = { ...ARTICLE, is_author: true };

export const DESIGN = { name: "Design", slug: "design" };
export const CODE = { name: "Code", slug: "code" };
export const ACTUALITES = { name: "Actualités", slug: "actualites" };
export const TUTORIELS = { name: "Tutoriels", slug: "tutoriels" };

// La liste rend un extrait à la place du texte : un article de détail n'y passerait pas.
export const ARTICLE_DE_LISTE: ArticleListItem = {
  ...CHAMPS_COMMUNS,
  excerpt: "Un extrait de test.",
  excerpt_truncated: false,
};
