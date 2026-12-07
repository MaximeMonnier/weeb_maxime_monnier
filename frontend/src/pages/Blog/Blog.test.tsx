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
  useNavigate,
} from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import Blog from "./Blog";
import { saveTokens } from "../../lib/tokens";
import type { Categorie } from "../../types/article";
import { ARTICLE_DE_LISTE as ARTICLE } from "../../test/articles";
import {
  appelCategories,
  appelReseau,
  couperLeReseau,
  dernierAppel,
  reponse,
  reponseDifferee,
  reponsePage,
  repondreSelonLAdresse,
  retablirLeReseau,
} from "../../test/reseau";
import { simulerLesDialogues } from "../../test/modale";

const ARTICLE_PLUS_ANCIEN = { ...ARTICLE, id: 2, title: "Article plus ancien" };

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
  const naviguer = useNavigate();
  return (
    <>
      <p data-testid="adresse">{`${pathname}${search}`}</p>
      <Link to="/blog?q=autre">Autre adresse</Link>
      <button type="button" onClick={() => naviguer(-1)}>
        Page précédente
      </button>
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
async function publierUnArticle(bouton = "Publier l'article") {
  await userEvent.type(
    screen.getByLabelText("Titre de l'article"),
    ARTICLE_PUBLIE.title,
  );
  await userEvent.type(
    screen.getByLabelText("Contenu de l'article"),
    "Un contenu assez long pour être publié.",
  );
  await userEvent.click(screen.getByRole("button", { name: bouton }));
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

  it("donne au formulaire de création les catégories déjà lues pour la barre", async () => {
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));

    const groupe = within(screen.getByRole("group", { name: "Catégories" }));
    expect(groupe.getAllByRole("checkbox")).toHaveLength(CATEGORIES.length);
    expect(groupe.getByLabelText("Design")).not.toBeChecked();
    expect(appelCategories).toHaveBeenCalledTimes(1);
  });

  it("annonce l'article publié par son lien, même sous un filtre", async () => {
    // Sous un filtre, la liste rechargée ne le contient pas : seul le message le montre.
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockResolvedValueOnce(reponse(201, ARTICLE_PUBLIE))
      .mockResolvedValueOnce(reponsePage([ARTICLE]));
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    rendreLeBlog("/blog?category=design");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", LIEN_DE_CONNEXION),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    const fenetre = document.querySelector("dialog");
    expect(fenetre).toHaveAttribute("open");

    await publierUnArticle();

    // La liste a sa propre zone `status` : celle-ci se désigne par son texte.
    const annonce = await screen.findByText("Article publié :", { exact: false });
    expect(annonce).toHaveAttribute("role", "status");
    expect(
      within(annonce).getByRole("link", { name: ARTICLE_PUBLIE.title }),
    ).toHaveAttribute("href", `/articles/${ARTICLE_PUBLIE.id}`);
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

    await publierUnArticle("Enregistrer le brouillon");

    expect(await screen.findByText(/Brouillon enregistré/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mes articles" })).toHaveAttribute(
      "href",
      "/mes-articles",
    );
    expect(document.querySelector("dialog")).not.toHaveAttribute("open");
    expect(appelReseau).toHaveBeenCalledTimes(2);

    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));

    // Aucune zone `status` n'annonce plus rien : celle de la liste et celle du message.
    for (const zone of screen.getAllByRole("status")) {
      expect(zone).toBeEmptyDOMElement();
    }
  });
});

describe("Blog — fenêtre de création rouverte", () => {
  it("le refus disparaît à la réouverture", async () => {
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await userEvent.type(screen.getByLabelText("Titre de l'article"), "   ");
    await userEvent.type(
      screen.getByLabelText("Contenu de l'article"),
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
    expect(screen.getByLabelText("Contenu de l'article")).toHaveValue(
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
    const { promesse, livrer: livrerLaReponse } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockReturnValueOnce(promesse);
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
    const { promesse, livrer: livrerLaReponse } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockReturnValueOnce(promesse);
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
    const { promesse, livrer } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE], PAGE_2))
      .mockReturnValueOnce(promesse);
    await afficherLeBlog();

    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));
    expect(screen.getByRole("button", BOUTON_PAGE_SUIVANTE)).toBeDisabled();
    livrer(reponsePage([ARTICLE_PLUS_ANCIEN]));

    expect(
      await screen.findByText(ARTICLE_PLUS_ANCIEN.title),
    ).toBeInTheDocument();
    // `next` est absolue : la suivre doublerait le préfixe de l'API.
    expect(appelReseau).toHaveBeenLastCalledWith(
      `${import.meta.env.VITE_API_URL}/articles/?page=2`,
      expect.anything(),
    );
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual([ARTICLE.title, ARTICLE_PLUS_ANCIEN.title]);
    expect(
      screen.queryByRole("button", BOUTON_PAGE_SUIVANTE),
    ).not.toBeInTheDocument();
  });
});

describe("Blog — retour arrière", () => {
  const reculer = () =>
    userEvent.click(screen.getByRole("button", { name: "Page précédente" }));

  it("rend la liste telle quelle au retour arrière, pages suivantes comprises", async () => {
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE], PAGE_2))
      .mockResolvedValueOnce(reponsePage([ARTICLE_PLUS_ANCIEN]));
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_PAGE_SUIVANTE));
    await screen.findByText(ARTICLE_PLUS_ANCIEN.title);
    await userEvent.click(screen.getByRole("link", LIEN_DE_CONNEXION));
    expect(screen.queryByText(ARTICLE.title)).not.toBeInTheDocument();

    await reculer();

    // Sans attente : le navigateur replace l'écran dès ce rendu.
    expect(screen.getByText(ARTICLE.title)).toBeInTheDocument();
    expect(screen.getByText(ARTICLE_PLUS_ANCIEN.title)).toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledTimes(2);
  });

  it("recharge la liste affichée quand le filtre a changé pendant l'envoi", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau
      .mockResolvedValueOnce(reponsePage([ARTICLE]))
      .mockReturnValueOnce(promesse);
    saveTokens({ access: "jeton-acces", refresh: "jeton-renouvellement" });
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("button", BOUTON_DE_CREATION));
    await publierUnArticle();
    await userEvent.click(screen.getByRole("link", { name: "Autre adresse" }));
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    await act(async () => livrer(reponse(201, ARTICLE_PUBLIE)));

    await waitFor(() => expect(appelReseau).toHaveBeenCalledTimes(4));
    expect(parametres(dernierAppel().url).get("q")).toBe("autre");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();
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

  it("la même recherche n'ajoute pas d'entrée d'historique", async () => {
    await afficherLeBlog();
    await userEvent.click(screen.getByRole("link", { name: "Autre adresse" }));
    await waitFor(() =>
      expect(screen.getByLabelText(CHAMP_DE_RECHERCHE)).toHaveValue("autre"),
    );

    await userEvent.type(screen.getByLabelText(CHAMP_DE_RECHERCHE), "{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Page précédente" }));

    // Une entrée de trop ramènerait à la même recherche au lieu du blog entier.
    expect(adresse()).toHaveTextContent(/^\/blog$/);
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
  it("annonce dans la même zone le chargement puis la liste vide", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValueOnce(promesse);
    rendreLeBlog();

    expect(screen.queryByText(LISTE_VIDE)).not.toBeInTheDocument();
    const zone = screen.getByText("Chargement…");
    expect(zone).toHaveAttribute("role", "status");

    livrer(reponsePage([]));

    // Le même élément : une région live apparue avec son texte n'est pas annoncée.
    expect(await screen.findByText(LISTE_VIDE)).toBe(zone);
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

    await waitFor(() =>
      expect(alerte()).toHaveTextContent("Ce contenu n'est plus disponible."),
    );
  });
});
