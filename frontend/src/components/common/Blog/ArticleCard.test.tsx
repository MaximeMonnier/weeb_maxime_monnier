import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useParams,
} from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ArticleCard from "./ArticleCard";
import { ROUTES } from "../../../routes";
import { ARTICLE_DE_LISTE as ARTICLE } from "../../../test/articles";

const CATEGORIES = [
  { name: "Actualités", slug: "actualites" },
  { name: "Tutoriels", slug: "tutoriels" },
];

// Chemin lu dans ROUTES : renommer la route du détail fait tomber le test.
const ROUTE_DU_DETAIL = ROUTES.find(({ path }) => path === "/articles/:id");

function PageDuDetail() {
  return <p>Page du détail {useParams().id}</p>;
}

function PageDuBlog() {
  return <p>Page du blog {useLocation().search}</p>;
}

afterEach(cleanup);

describe("ArticleCard", () => {
  it("mène au détail de l'article", async () => {
    if (!ROUTE_DU_DETAIL) throw new Error("/articles/:id a quitté ROUTES.");
    render(
      <MemoryRouter initialEntries={["/blog"]}>
        <Routes>
          <Route path="/blog" element={<ArticleCard article={ARTICLE} />} />
          <Route path={ROUTE_DU_DETAIL.path} element={<PageDuDetail />} />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByText(ARTICLE.title));

    expect(
      await screen.findByText(`Page du détail ${ARTICLE.id}`),
    ).toBeInTheDocument();
  });

  it("affiche ses catégories et mène au filtre", async () => {
    render(
      <MemoryRouter initialEntries={["/accueil"]}>
        <Routes>
          <Route
            path="/accueil"
            element={<ArticleCard article={{ ...ARTICLE, categories: CATEGORIES }} />}
          />
          <Route path="/blog" element={<PageDuBlog />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Actualités")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Tutoriels" }));

    expect(
      await screen.findByText("Page du blog ?category=tutoriels"),
    ).toBeInTheDocument();
  });

  it("ne contient aucun lien imbriqué", () => {
    const { container } = render(
      <MemoryRouter>
        <ArticleCard article={{ ...ARTICLE, categories: CATEGORIES }} />
      </MemoryRouter>,
    );

    expect(screen.getAllByRole("link")).toHaveLength(1 + CATEGORIES.length);
    expect(container.querySelector("a a")).toBeNull();
    // jsdom ne calcule pas les calques : ces classes sont la seule trace du lien étiré.
    expect(container.querySelector("article")).toHaveClass("relative");
    expect(screen.getByRole("link", { name: ARTICLE.title })).toHaveClass(
      "after:absolute",
      "after:inset-0",
    );
    expect(screen.getByRole("link", { name: "Tutoriels" })).toHaveClass(
      "relative",
      "z-10",
    );
  });

  it("affiche Brouillon pour un brouillon", () => {
    render(
      <MemoryRouter>
        <ArticleCard article={{ ...ARTICLE, status: "draft" }} />
      </MemoryRouter>,
    );

    expect(screen.getByText("Brouillon")).toBeInTheDocument();
  });

  it("n'affiche pas Brouillon pour un article publié", () => {
    render(
      <MemoryRouter>
        <ArticleCard article={ARTICLE} />
      </MemoryRouter>,
    );

    expect(screen.queryByText("Brouillon")).not.toBeInTheDocument();
  });

  it("affiche l'extrait en texte simple", () => {
    const extrait = "## Titre\n\nUn **mot** et - rien";
    render(
      <MemoryRouter>
        <ArticleCard article={{ ...ARTICLE, excerpt: extrait }} />
      </MemoryRouter>,
    );

    const paragraphe = screen.getByText("Titre", { exact: false });
    expect(paragraphe).toHaveTextContent("Titre Un mot et - rien");
    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(document.querySelector("strong")).toBeNull();
  });

  it("pose le titre en niveau 2, sous le titre de la page", () => {
    render(
      <MemoryRouter>
        <ArticleCard article={ARTICLE} />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: ARTICLE.title }),
    ).toBeInTheDocument();
  });

  it("ne suspend que l'extrait que l'API dit coupé", () => {
    const { rerender } = render(
      <MemoryRouter>
        <ArticleCard article={ARTICLE} />
      </MemoryRouter>,
    );

    expect(screen.getByText(ARTICLE.excerpt)).toBeInTheDocument();
    expect(
      screen.queryByText(`${ARTICLE.excerpt}...`),
    ).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <ArticleCard article={{ ...ARTICLE, excerpt_truncated: true }} />
      </MemoryRouter>,
    );

    expect(screen.getByText(`${ARTICLE.excerpt}...`)).toBeInTheDocument();
  });

  it("montre l'image d'un article, et un cadre de même ratio à celui qui n'en a pas", () => {
    const couverture = "http://localhost:8000/media/articles/couverture.jpg";
    const { container, rerender } = render(
      <MemoryRouter>
        <ArticleCard article={{ ...ARTICLE, cover: couverture }} />
      </MemoryRouter>,
    );

    const image = container.querySelector("article")?.firstElementChild;
    expect(image?.tagName).toBe("IMG");
    expect(image).toHaveAttribute("src", couverture);
    expect(image).toHaveAttribute("loading", "lazy");
    expect(image).toHaveClass("aspect-video");

    rerender(
      <MemoryRouter>
        <ArticleCard article={{ ...ARTICLE, cover: null }} />
      </MemoryRouter>,
    );

    const cadre = container.querySelector("article")?.firstElementChild;
    expect(cadre?.tagName).toBe("DIV");
    expect(cadre).toHaveClass("aspect-video");
  });

  it("n'affiche pas la marque qu'une coupe laisse ouverte, et seulement sur un extrait coupé", () => {
    render(
      <MemoryRouter>
        <ArticleCard
          article={{
            ...ARTICLE,
            excerpt: "Un [lien](https://exem",
            excerpt_truncated: true,
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("Un lien...")).toBeInTheDocument();
    cleanup();

    render(
      <MemoryRouter>
        <ArticleCard article={{ ...ARTICLE, excerpt: "Un [lien](https://exem" }} />
      </MemoryRouter>,
    );

    expect(screen.getByText("Un [lien](https://exem")).toBeInTheDocument();
  });
});
