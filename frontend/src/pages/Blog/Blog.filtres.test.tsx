import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import MainLayout from "../../layouts/MainLayout";
import Blog from "./Blog";
import { ARTICLE_DE_LISTE as ARTICLE } from "../../test/articles";
import {
  adresse,
  afficherLeBlog,
  CATEGORIES,
  LIEN_DE_CONNEXION,
  LISTE_VIDE,
  parametres,
  preparerLeBlog,
  rendreLeBlog,
} from "../../test/blog";
import {
  appelCategories,
  appelReseau,
  dernierAppel,
  reponse,
  reponsePage,
} from "../../test/reseau";
import { alerte, rangerLeCasEtLeStockage, rendre } from "../../test/rendu";

beforeEach(preparerLeBlog);

afterEach(rangerLeCasEtLeStockage);

describe("Blog : recherche", () => {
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
      screen.getByText("Retour vers /blog?q=formulaires"),
    ).toBeInTheDocument();
  });

  it("une adresse au q réduit à rien par l'API rend la liste complète", async () => {
    rendreLeBlog("/blog?q=%00%20");
    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();

    expect(parametres(appelReseau.mock.calls[0][0]).has("q")).toBe(false);
    expect(screen.getByLabelText(CHAMP_DE_RECHERCHE)).toHaveValue("");
  });

  it("coupe la recherche à 200 caractères, à l'écran comme à l'API", async () => {
    appelReseau.mockResolvedValue(reponsePage([]));
    rendreLeBlog(`/blog?q=${"a".repeat(250)}`);
    const coupee = "a".repeat(200);

    expect(
      await screen.findByText(`Aucun article ne correspond à « ${coupee} ».`),
    ).toBeInTheDocument();
    expect(parametres(appelReseau.mock.calls[0][0]).get("q")).toBe(coupee);
    expect(screen.getByLabelText(CHAMP_DE_RECHERCHE)).toHaveValue(coupee);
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

describe("Blog : position dans la page", () => {
  it("reste en place au filtre, remonte au clic sur « Blog » et sur une carte", async () => {
    // jsdom n'a pas `scrollTo`.
    const defiler = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    onTestFinished(() => defiler.mockRestore());
    appelReseau.mockResolvedValue(
      reponsePage([{ ...ARTICLE, categories: [CATEGORIES[1]] }]),
    );
    rendre(
      <MemoryRouter initialEntries={["/blog"]}>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/blog" element={<Blog />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const barre = await screen.findByRole("navigation", { name: "Catégories" });
    await userEvent.click(within(barre).getByRole("link", { name: "Design" }));
    await userEvent.type(
      screen.getByLabelText("Rechercher un article"),
      "mode{Enter}",
    );

    await waitFor(() =>
      expect(parametres(dernierAppel().url).get("q")).toBe("mode"),
    );
    expect(defiler).not.toHaveBeenCalled();

    const entete = screen.getByRole("navigation", {
      name: "Navigation principale",
    });
    // Le premier des deux « Blog » : en-tête de bureau, puis menu mobile.
    await userEvent.click(within(entete).getAllByRole("link", { name: "Blog" })[0]);

    expect(defiler).toHaveBeenCalledExactlyOnceWith(0, 0);

    // Une puce de carte lance un nouveau parcours, hors de la barre : elle remonte aussi.
    const carte = await screen.findByRole("article");
    await userEvent.click(within(carte).getByRole("link", { name: "Code" }));

    expect(defiler).toHaveBeenCalledTimes(2);
  });
});

describe("Blog : catégories", () => {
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
