import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import Blog from "./Blog";
import { saveTokens } from "../../lib/tokens";
import type { ArticleListItem, Categorie } from "../../types/article";
import {
  appelCategories,
  appelReseau,
  couperLeReseau,
  dernierAppel,
  reponse,
  repondreSelonLAdresse,
  retablirLeReseau,
} from "../../test/reseau";
import { ouvrirFenetre, simulerLesDialogues } from "../../test/modale";

const ARTICLE: ArticleListItem = {
  id: 1,
  title: "Premier article",
  excerpt: "Un extrait de test.",
  excerpt_truncated: false,
  cover: null,
  author: "Jean Dupont",
  status: "published",
  categories: [],
  created_at: "2026-09-01T10:00:00Z",
};

const ARTICLE_PLUS_ANCIEN = { ...ARTICLE, id: 2, title: "Article plus ancien" };

function reponsePage(results: (typeof ARTICLE)[], next: string | null = null) {
  return reponse(200, { count: results.length, next, previous: null, results });
}

const PAGE_2 = "http://localhost:8000/api/articles/?page=2";

const CATEGORIES: Categorie[] = [
  { name: "Design", slug: "design" },
  { name: "Code", slug: "code" },
];

function PageDeConnexion() {
  const { state } = useLocation() as { state: { depuis?: string } | null };
  return (
    <>
      <p>Page de connexion</p>
      <p>Origine : {state?.depuis}</p>
    </>
  );
}

function SondeDAdresse() {
  const { pathname, search } = useLocation();
  return (
    <>
      <p data-testid="adresse">{`${pathname}${search}`}</p>
      <Link to="/blog?q=autre">Autre adresse</Link>
    </>
  );
}

function rendreLeBlog(entree = "/blog") {
  render(
    <MemoryRouter initialEntries={[entree]}>
      <Routes>
        <Route path="/blog" element={<Blog />} />
        <Route path="/login" element={<PageDeConnexion />} />
      </Routes>
      <SondeDAdresse />
    </MemoryRouter>,
  );
}

async function afficherLeBlog() {
  rendreLeBlog();
  // Attendre la liste : sinon un rendu tombe après le cas.
  expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();
}

const ARTICLE_PUBLIE = { ...ARTICLE, id: 3, title: "Article tout juste publié" };

// Dans la fenêtre de création déjà ouverte.
async function publierUnArticle() {
  await userEvent.type(
    screen.getByLabelText("Titre de l'article"),
    ARTICLE_PUBLIE.title,
  );
  await userEvent.type(
    screen.getByLabelText("Description de votre article"),
    "Un contenu assez long pour être publié.",
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Publier l'article" }),
  );
}

const BOUTON_DE_CREATION = { name: "Créer un article" };
const LIEN_DE_CONNEXION = { name: "Se connecter pour publier" };
const BOUTON_PAGE_SUIVANTE = { name: "Voir plus d'articles" };

const LISTE_VIDE = "Aucun article n'a encore été publié.";
const SERVEUR_INJOIGNABLE =
  "Le serveur est injoignable. Vérifiez votre connexion, puis réessayez.";
const SERVICE_INDISPONIBLE =
  "Le service est momentanément indisponible. Réessayez dans un instant.";

const alerte = () => screen.getByRole("alert");

// L'adresse d'un appel se lit par ses paramètres : `page=` s'ajoute en fin d'URL.
// La base, parce qu'en CI VITE_API_URL vaut `/api`, relatif : `new URL` seul lèverait.
const parametres = (url: string) =>
  new URL(url, window.location.origin).searchParams;
const adresse = () => screen.getByTestId("adresse");

beforeEach(() => {
  couperLeReseau();
  appelReseau.mockResolvedValue(reponsePage([ARTICLE]));
  appelCategories.mockReset();
  appelCategories.mockResolvedValue(reponse(200, CATEGORIES));
  repondreSelonLAdresse();
  simulerLesDialogues();
});

afterEach(() => {
  cleanup();
  retablirLeReseau();
  localStorage.clear();
});

describe("Blog — création d'article", () => {
  it("propose au visiteur de se connecter plutôt que d'écrire", async () => {
    await afficherLeBlog();

    expect(
      screen.queryByRole("button", BOUTON_DE_CREATION),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("link", LIEN_DE_CONNEXION));

    expect(screen.getByText("Page de connexion")).toBeInTheDocument();
    // La connexion doit pouvoir ramener ici.
    expect(screen.getByText("Origine : /blog")).toBeInTheDocument();
  });

  it("ouvre la fenêtre de création à l'utilisateur connecté", async () => {
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();

    expect(
      screen.queryByRole("link", LIEN_DE_CONNEXION),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));

    expect(ouvrirFenetre).toHaveBeenCalledOnce();
  });

  it("donne au formulaire de création les catégories déjà lues pour la barre", async () => {
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));

    const groupe = within(screen.getByRole("group", { name: "Catégories" }));
    expect(groupe.getAllByRole("checkbox")).toHaveLength(CATEGORIES.length);
    expect(groupe.getByLabelText("Design")).not.toBeChecked();
    expect(appelCategories).toHaveBeenCalledTimes(1);
  });

  it("publication ferme la modale et recharge la liste", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockResolvedValueOnce(reponse(201))
      .mockResolvedValueOnce(reponsePage([ARTICLE_PUBLIE, ARTICLE]));
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    const fenetre = document.querySelector("dialog");
    expect(fenetre).toHaveAttribute("open");

    await publierUnArticle();

    expect(
      await screen.findByText(ARTICLE_PUBLIE.title, { selector: "h3 a" }),
    ).toBeInTheDocument();
    expect(fenetre).not.toHaveAttribute("open");
    expect(appelReseau).toHaveBeenCalledTimes(3);
  });

  it("un brouillon enregistré renvoie vers Mes articles, sans recharger la liste publique", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockResolvedValueOnce(reponse(201, { ...ARTICLE_PUBLIE, status: "draft" }));
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await userEvent.click(screen.getByLabelText("Enregistrer comme brouillon"));

    await publierUnArticle();

    expect(await screen.findByText(/Brouillon enregistré/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mes articles" })).toHaveAttribute(
      "href",
      "/mes-articles",
    );
    expect(document.querySelector("dialog")).not.toHaveAttribute("open");
    expect(appelReseau).toHaveBeenCalledTimes(2);
  });
});

describe("Blog — fenêtre de création rouverte", () => {
  it("le refus disparaît à la réouverture", async () => {
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await userEvent.type(screen.getByLabelText("Titre de l'article"), "   ");
    await userEvent.type(
      screen.getByLabelText("Description de votre article"),
      "Un contenu assez long pour être publié.",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Publier l'article" }),
    );
    expect(screen.getByText("Le titre est requis")).toBeInTheDocument();

    await userEvent.click(screen.getByText("✕"));
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));

    expect(screen.queryByText("Le titre est requis")).not.toBeInTheDocument();
    // Seul le refus part : le texte saisi reste, pour qui doit le copier.
    expect(screen.getByLabelText("Description de votre article")).toHaveValue(
      "Un contenu assez long pour être publié.",
    );
  });
});

describe("Blog — message d'ensemble de la fenêtre rouverte", () => {
  it("le refus de l'API disparaît à la réouverture", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockResolvedValueOnce(reponse(500));
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await publierUnArticle();
    expect(await screen.findByText(SERVICE_INDISPONIBLE)).toBeInTheDocument();

    await userEvent.click(screen.getByText("✕"));
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));

    expect(screen.queryByText(SERVICE_INDISPONIBLE)).not.toBeInTheDocument();
  });

  it("refuse la fenêtre fermée avant la réponse de l'envoi", async () => {
    let livrerLaReponse: (reponseHttp: unknown) => void = () => {};
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          livrerLaReponse = resolve;
        }),
      );
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    const fenetre = document.querySelector("dialog");
    await publierUnArticle();

    await userEvent.click(screen.getByText("✕"));

    expect(fenetre).toHaveAttribute("open");

    livrerLaReponse(reponse(500));

    expect(await screen.findByText(SERVICE_INDISPONIBLE)).toBeInTheDocument();
    expect(fenetre).toHaveAttribute("open");
  });

  it("le refus arrivé après une fermeture forcée disparaît à la réouverture", async () => {
    let livrerLaReponse: (reponseHttp: unknown) => void = () => {};
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          livrerLaReponse = resolve;
        }),
      );
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await publierUnArticle();

    // Le second Échap de Chrome, qui passe outre le refus de `cancel`.
    act(() => document.querySelector("dialog")?.close());
    livrerLaReponse(reponse(500));
    expect(await screen.findByText(SERVICE_INDISPONIBLE)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));

    expect(screen.queryByText(SERVICE_INDISPONIBLE)).not.toBeInTheDocument();
  });
});

describe("Blog — pages suivantes", () => {
  it("ne propose rien de plus quand la liste tient en une page", async () => {
    await afficherLeBlog();

    expect(
      screen.queryByRole("button", BOUTON_PAGE_SUIVANTE),
    ).not.toBeInTheDocument();
  });

  it("ajoute la page suivante sous la première", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE], PAGE_2))
      .mockResolvedValueOnce(reponsePage([ARTICLE_PLUS_ANCIEN]));
    await afficherLeBlog();

    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));

    expect(
      await screen.findByText(ARTICLE_PLUS_ANCIEN.title),
    ).toBeInTheDocument();
    // `next` est absolue : la suivre doublerait le préfixe de l'API.
    expect(appelReseau).toHaveBeenLastCalledWith(
      `${import.meta.env.VITE_API_URL}/articles/?page=2`,
      expect.anything(),
    );
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
    ).toEqual([ARTICLE.title, ARTICLE_PLUS_ANCIEN.title]);
    expect(
      screen.queryByRole("button", BOUTON_PAGE_SUIVANTE),
    ).not.toBeInTheDocument();
  });

  it("n'affiche pas deux fois l'article qu'une publication a repoussé", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE], PAGE_2))
      .mockResolvedValueOnce(reponsePage([ARTICLE, ARTICLE_PLUS_ANCIEN]));
    await afficherLeBlog();

    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));

    expect(
      await screen.findByText(ARTICLE_PLUS_ANCIEN.title),
    ).toBeInTheDocument();
    expect(screen.getAllByText(ARTICLE.title)).toHaveLength(1);
  });

  it("ignore une page arrivée après la publication", async () => {
    const page2 = reponsePage([ARTICLE_PLUS_ANCIEN]);
    let livrerPage2: (reponseHttp: unknown) => void = () => {};
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE], PAGE_2))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          livrerPage2 = resolve;
        }),
      )
      .mockResolvedValueOnce(reponse(201))
      .mockResolvedValueOnce(reponsePage([ARTICLE_PUBLIE, ARTICLE]));
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await publierUnArticle();
    expect(
      await screen.findByText(ARTICLE_PUBLIE.title, { selector: "h3 a" }),
    ).toBeInTheDocument();

    livrerPage2(page2);
    await waitFor(() => expect(page2.json).toHaveBeenCalled());
    await act(async () => {});

    expect(screen.queryByText(ARTICLE_PLUS_ANCIEN.title)).not.toBeInTheDocument();
  });

  it("bloque la page suivante pendant le rechargement d'après publication", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE], PAGE_2))
      .mockResolvedValueOnce(reponse(201))
      .mockReturnValueOnce(new Promise(() => {}));
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await publierUnArticle();

    await waitFor(() =>
      expect(screen.getByRole("button", BOUTON_PAGE_SUIVANTE)).toBeDisabled(),
    );
  });

  it("retire le bouton quand la page suivante a disparu", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE], PAGE_2))
      .mockResolvedValueOnce(
        reponse(404, { detail: "Page non valide." }),
      );
    await afficherLeBlog();

    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));

    await waitFor(() =>
      expect(
        screen.queryByRole("button", BOUTON_PAGE_SUIVANTE),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText(ARTICLE.title)).toBeInTheDocument();
    expect(alerte()).toBeEmptyDOMElement();
  });

  it("retire le message d'un échec avec le bouton quand la page a disparu", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE], PAGE_2))
      .mockResolvedValueOnce(reponse(500))
      .mockResolvedValueOnce(
        reponse(404, { detail: "Page non valide." }),
      );
    await afficherLeBlog();

    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));
    await waitFor(() =>
      expect(alerte()).toHaveTextContent(SERVICE_INDISPONIBLE),
    );
    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));

    await waitFor(() =>
      expect(
        screen.queryByRole("button", BOUTON_PAGE_SUIVANTE),
      ).not.toBeInTheDocument(),
    );
    expect(alerte()).toBeEmptyDOMElement();
  });

  it("garde la liste et le bouton quand une page suivante échoue", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE], PAGE_2))
      .mockResolvedValueOnce(reponse(500));
    await afficherLeBlog();

    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));

    await waitFor(() =>
      expect(alerte()).toHaveTextContent(SERVICE_INDISPONIBLE),
    );
    expect(screen.getByText(ARTICLE.title)).toBeInTheDocument();
    expect(screen.getByRole("button", BOUTON_PAGE_SUIVANTE)).toBeEnabled();
  });

  it("efface le message quand la page suivante finit par arriver", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE], PAGE_2))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(reponsePage([ARTICLE_PLUS_ANCIEN]));
    await afficherLeBlog();

    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));
    await waitFor(() =>
      expect(alerte()).toHaveTextContent(SERVEUR_INJOIGNABLE),
    );
    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));

    expect(
      await screen.findByText(ARTICLE_PLUS_ANCIEN.title),
    ).toBeInTheDocument();
    expect(alerte()).toBeEmptyDOMElement();
  });
});

describe("Blog — recherche", () => {
  const CHAMP_DE_RECHERCHE = "Rechercher un article";
  const BOUTON_DE_RECHERCHE = { name: "Rechercher" };

  it("la recherche validée interroge l'API et s'inscrit dans l'adresse", async () => {
    await afficherLeBlog();

    const champ = screen.getByLabelText(CHAMP_DE_RECHERCHE);
    // Entrée valide, les espaces de bord partent, et le focus reste dans le champ.
    await userEvent.type(champ, "  formulaires {Enter}");

    await waitFor(() =>
      expect(parametres(dernierAppel().url).get("q")).toBe("formulaires"),
    );
    expect(adresse()).toHaveTextContent("/blog?q=formulaires");
    expect(champ).toHaveFocus();
  });

  it("une adresse avec q ouvre la page déjà filtrée", async () => {
    rendreLeBlog("/blog?q=mode%20sombre");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    expect(parametres(appelReseau.mock.calls[0][0]).get("q")).toBe(
      "mode sombre",
    );
    expect(screen.getByLabelText(CHAMP_DE_RECHERCHE)).toHaveValue("mode sombre");

    // Le retour arrière change l'adresse sans toucher au champ : il doit la suivre.
    await userEvent.click(screen.getByRole("link", { name: "Autre adresse" }));

    await waitFor(() =>
      expect(screen.getByLabelText(CHAMP_DE_RECHERCHE)).toHaveValue("autre"),
    );
  });

  it("se connecter depuis une recherche y ramène", async () => {
    rendreLeBlog("/blog?q=formulaires");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("link", LIEN_DE_CONNEXION));

    expect(
      screen.getByText("Origine : /blog?q=formulaires"),
    ).toBeInTheDocument();
  });

  it("une adresse au q réduit à rien par l'API rend la liste complète", async () => {
    rendreLeBlog("/blog?q=%00%20");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    expect(parametres(appelReseau.mock.calls[0][0]).has("q")).toBe(false);
    expect(screen.getByLabelText(CHAMP_DE_RECHERCHE)).toHaveValue("");
  });

  it("une recherche sans résultat le dit", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockResolvedValueOnce(reponsePage([]));
    await afficherLeBlog();

    await userEvent.type(screen.getByLabelText(CHAMP_DE_RECHERCHE), "zzz");
    await userEvent.click(screen.getByRole("button", BOUTON_DE_RECHERCHE));

    expect(
      await screen.findByText("Aucun article ne correspond à « zzz »."),
    ).toBeInTheDocument();
    expect(screen.queryByText(LISTE_VIDE)).not.toBeInTheDocument();
  });

  it("un champ vidé rend la liste complète", async () => {
    rendreLeBlog("/blog?q=x");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText(CHAMP_DE_RECHERCHE));
    await userEvent.click(screen.getByRole("button", BOUTON_DE_RECHERCHE));

    await waitFor(() =>
      expect(parametres(dernierAppel().url).has("q")).toBe(false),
    );
    expect(adresse()).toHaveTextContent(/^\/blog$/);
  });
});

describe("Blog — catégories", () => {
  const puce = (nom: string) => screen.findByRole("link", { name: nom });

  it("filtre par catégorie depuis la barre", async () => {
    await afficherLeBlog();

    await userEvent.click(await puce("Design"));

    const barre = screen.getByRole("navigation", { name: "Catégories" });
    expect(within(barre).getAllByRole("link")).toHaveLength(3);
    await waitFor(() =>
      expect(parametres(dernierAppel().url).get("category")).toBe("design"),
    );
    // Un nouveau filtre repart de la première page.
    expect(parametres(dernierAppel().url).get("page")).toBe("1");
    expect(adresse()).toHaveTextContent("/blog?category=design");
    expect(screen.getByRole("link", { name: "Design" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("link", { name: "Code" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("ouvre directement une catégorie", async () => {
    rendreLeBlog("/blog?category=design");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    expect(parametres(appelReseau.mock.calls[0][0]).get("category")).toBe(
      "design",
    );
    expect(await puce("Design")).toHaveAttribute("aria-current", "true");
  });

  it("combine catégorie et recherche", async () => {
    rendreLeBlog("/blog?q=formulaires");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    await userEvent.click(await puce("Code"));

    await waitFor(() =>
      expect(parametres(dernierAppel().url).get("category")).toBe("code"),
    );
    expect(parametres(dernierAppel().url).get("q")).toBe("formulaires");
    expect(adresse()).toHaveTextContent("/blog?category=code&q=formulaires");

    // La recherche suivante garde la catégorie.
    const champ = screen.getByLabelText("Rechercher un article");
    await userEvent.clear(champ);
    await userEvent.type(champ, "mode{Enter}");

    await waitFor(() =>
      expect(parametres(dernierAppel().url).get("q")).toBe("mode"),
    );
    expect(parametres(dernierAppel().url).get("category")).toBe("code");
  });

  it("retire le filtre de catégorie par Toutes, en gardant la recherche", async () => {
    rendreLeBlog("/blog?category=design&q=formulaires");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    await userEvent.click(await puce("Toutes"));

    await waitFor(() =>
      expect(parametres(dernierAppel().url).has("category")).toBe(false),
    );
    expect(parametres(dernierAppel().url).get("q")).toBe("formulaires");
    expect(adresse()).toHaveTextContent("/blog?q=formulaires");
    expect(screen.getByRole("link", { name: "Toutes" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("une catégorie sans article le dit", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockResolvedValueOnce(reponsePage([]));
    await afficherLeBlog();

    await userEvent.click(await puce("Design"));

    expect(
      await screen.findByText("Aucun article dans la catégorie « Design »."),
    ).toBeInTheDocument();
    expect(screen.queryByText(LISTE_VIDE)).not.toBeInTheDocument();
  });

  it("nomme la catégorie inconnue dans le message vide", async () => {
    appelReseau.mockResolvedValueOnce(reponsePage([]));
    rendreLeBlog("/blog?category=ancien-slug");

    expect(
      await screen.findByText("Aucun article dans la catégorie « ancien-slug »."),
    ).toBeInTheDocument();
  });

  it("une catégorie blanche dans l'adresse rend la liste complète", async () => {
    rendreLeBlog("/blog?category=%20");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    expect(parametres(appelReseau.mock.calls[0][0]).has("category")).toBe(false);
    expect(await puce("Toutes")).toHaveAttribute("aria-current", "true");
  });

  it("garde la liste sans catégories lisibles", async () => {
    appelCategories.mockResolvedValue(reponse(500));
    await afficherLeBlog();
    await act(async () => {});

    expect(
      screen.queryByRole("link", { name: "Toutes" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "Catégories" }),
    ).not.toBeInTheDocument();
    expect(alerte()).toBeEmptyDOMElement();
  });
});

describe("Blog — titre de la page", () => {
  it("pose un seul titre de niveau 1", async () => {
    await afficherLeBlog();

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });
});

describe("Blog — premier chargement", () => {
  it("ne suspend que l'extrait que l'API dit coupé", async () => {
    const ARTICLE_COUPE = {
      ...ARTICLE_PLUS_ANCIEN,
      excerpt: "Le début d'un long article",
      excerpt_truncated: true,
    };
    appelReseau.mockResolvedValueOnce(reponsePage([ARTICLE, ARTICLE_COUPE]));
    await afficherLeBlog();

    expect(screen.getByText(ARTICLE.excerpt)).toBeInTheDocument();
    expect(
      screen.queryByText(`${ARTICLE.excerpt}...`),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(`${ARTICLE_COUPE.excerpt}...`),
    ).toBeInTheDocument();
  });

  it("montre l'image d'un article, et un cadre de même ratio à celui qui n'en a pas", async () => {
    const ARTICLE_ILLUSTRE = {
      ...ARTICLE_PLUS_ANCIEN,
      cover: "http://localhost:8000/media/articles/couverture.jpg",
    };
    appelReseau.mockResolvedValueOnce(reponsePage([ARTICLE, ARTICLE_ILLUSTRE]));
    await afficherLeBlog();

    const enTete = (titre: string) =>
      screen.getByText(titre).closest("article")?.firstElementChild;

    const image = enTete(ARTICLE_ILLUSTRE.title);
    expect(image?.tagName).toBe("IMG");
    expect(image).toHaveAttribute("src", ARTICLE_ILLUSTRE.cover);
    expect(image).toHaveAttribute("loading", "lazy");
    expect(image).toHaveClass("aspect-video");

    const cadre = enTete(ARTICLE.title);
    expect(cadre?.tagName).toBe("DIV");
    expect(cadre).toHaveClass("aspect-video");
  });

  it("n'annonce la liste vide qu'une fois la première page arrivée", async () => {
    let livrer: (reponse: unknown) => void = () => {};
    appelReseau.mockReturnValueOnce(
      new Promise((resolve) => {
        livrer = resolve;
      }),
    );
    rendreLeBlog();

    expect(screen.queryByText(LISTE_VIDE)).not.toBeInTheDocument();
    expect(screen.getByText("Chargement…")).toBeInTheDocument();

    livrer(reponsePage([]));

    expect(await screen.findByText(LISTE_VIDE)).toBeInTheDocument();
    expect(screen.queryByText("Chargement…")).not.toBeInTheDocument();
    expect(alerte()).toBeEmptyDOMElement();
  });

  it("signale un serveur injoignable plutôt qu'un blog vide", async () => {
    appelReseau.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    rendreLeBlog();

    await waitFor(() =>
      expect(alerte()).toHaveTextContent(SERVEUR_INJOIGNABLE),
    );
    expect(screen.queryByText(LISTE_VIDE)).not.toBeInTheDocument();
  });

  it("signale une panne du serveur plutôt qu'un blog vide", async () => {
    appelReseau.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => {
        throw new SyntaxError("Unexpected token '<'");
      },
    });
    rendreLeBlog();

    await waitFor(() =>
      expect(alerte()).toHaveTextContent(SERVICE_INDISPONIBLE),
    );
    expect(screen.queryByText(LISTE_VIDE)).not.toBeInTheDocument();
  });

  it("signale un 404, qu'aucune suppression n'explique sur la première page", async () => {
    appelReseau.mockResolvedValueOnce(
      reponse(404, { detail: "Introuvable." }),
    );
    rendreLeBlog();

    await waitFor(() => expect(alerte()).toHaveTextContent("Introuvable."));
  });
});
