import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MemoryRouter,
  RouterProvider,
  Route,
  Routes,
  createMemoryRouter,
} from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import FormLogin from "./FormLogin";
import ArticleDetails from "../../../pages/Blog/ArticleDetails";
import { cleArticle, cleDeListe, queryClient } from "../../../lib/queryClient";
import { ARTICLE } from "../../../test/articles";
import { JETONS_VALIDES, jetonFactice } from "../../../test/jetons";
import { simulerLesDialogues } from "../../../test/modale";
import {
  appelReseau,
  couperLeReseau,
  dernierAppel,
  reponse,
  reponseDifferee,
  repondreSelonLAdresse,
  requeteEnvoyee,
} from "../../../test/reseau";
import { alerte, rangerLeCasEtLeStockage, rendre } from "../../../test/rendu";

function afficherFormulaire(etat?: unknown) {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/login", state: etat }]}>
      <Routes>
        <Route path="/login" element={<FormLogin />} />
        <Route path="/" element={<p>Page d'accueil</p>} />
        <Route path="/blog" element={<p>Page du blog</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

// Un routeur à données : le test change de page et revient en arrière sans bouton d'essai.
function afficherAvecHistorique(historique: string[]) {
  const router = createMemoryRouter(
    [
      { path: "/login", element: <FormLogin /> },
      { path: "/", element: <p>Page d'accueil</p> },
      { path: "/blog", element: <p>Page du blog</p> },
    ],
    { initialEntries: historique },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const champEmail = () => screen.getByLabelText("Adresse email");
const champMotDePasse = () => screen.getByLabelText("Mot de passe");
const bouton = () => screen.getByRole("button");

async function remplirEtEnvoyer(email: string, motDePasse: string) {
  if (email) await userEvent.type(champEmail(), email);
  if (motDePasse) await userEvent.type(champMotDePasse(), motDePasse);
  await userEvent.click(bouton());
}

beforeEach(couperLeReseau);

afterEach(rangerLeCasEtLeStockage);

describe("FormLogin : refus avant tout appel", () => {
  it("nomme les deux champs vides", async () => {
    afficherFormulaire();

    await remplirEtEnvoyer("", "");

    expect(screen.getByText("L'email est requis")).toBeInTheDocument();
    expect(screen.getByText("Le mot de passe est requis")).toBeInTheDocument();
    expect(appelReseau).not.toHaveBeenCalled();
  });

  it("refuse un email sans domaine", async () => {
    afficherFormulaire();

    await remplirEtEnvoyer("jean.dupont@example", "motdepasse123");

    expect(screen.getByText("L'email n'est pas valide")).toBeInTheDocument();
    expect(appelReseau).not.toHaveBeenCalled();
  });
});

describe("FormLogin : réponse de l'API", () => {
  it("substitue son libellé au 401 de simplejwt", async () => {
    appelReseau.mockResolvedValue(
      reponse(401, {
        detail: "Aucun compte actif n'a été trouvé avec les identifiants fournis",
      }),
    );
    afficherFormulaire();

    await remplirEtEnvoyer("jean.dupont@example.com", "motdepasse123");

    expect(alerte()).toHaveTextContent(/^Connexion impossible\./);
    // Ni le champ fautif ni l'existence du compte : sinon énumération des comptes.
    expect(alerte()).toHaveTextContent(/validé par un administrateur\.$/);
    expect(localStorage.getItem("access")).toBeNull();
  });

  it("garde les deux jetons et mène à l'accueil après un succès", async () => {
    appelReseau.mockResolvedValue(reponse(200, JETONS_VALIDES));
    afficherFormulaire();

    await remplirEtEnvoyer("jean.dupont@example.com", "motdepasse123");

    expect(await screen.findByText("Page d'accueil")).toBeInTheDocument();
    expect(requeteEnvoyee()).toEqual({
      url: expect.stringMatching(/\/auth\/login\/$/),
      methode: "POST",
      corps: {
        email: "jean.dupont@example.com",
        password: "motdepasse123",
      },
    });
    expect(localStorage.getItem("access")).toBe(JETONS_VALIDES.access);
    expect(localStorage.getItem("refresh")).toBe(JETONS_VALIDES.refresh);
  });

  it("oublie les listes et les articles lus par le membre d'avant", async () => {
    const autreMembre = jetonFactice({ membre: "2" });
    appelReseau.mockResolvedValue(reponse(200, { access: autreMembre, refresh: autreMembre }));
    queryClient.setQueryData(cleDeListe("/articles/mine/", "a"), { pages: [], pageParams: [] });
    queryClient.setQueryData(cleArticle(3), { id: 3, title: "Brouillon d'avant" });
    afficherFormulaire();

    await remplirEtEnvoyer("jean.dupont@example.com", "motdepasse123");

    expect(await screen.findByText("Page d'accueil")).toBeInTheDocument();
    expect(queryClient.getQueryData(cleDeListe("/articles/mine/", "a"))).toBeUndefined();
    expect(queryClient.getQueryData(cleArticle(3))).toBeUndefined();
  });

  it("relit l'article affiché avec le jeton neuf", async () => {
    repondreSelonLAdresse();
    simulerLesDialogues();
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockImplementation((url: string) =>
      url.endsWith("/auth/login/") ? promesse : Promise.resolve(reponse(200, ARTICLE)),
    );
    const router = createMemoryRouter(
      [
        { path: "/login", element: <FormLogin /> },
        { path: "/articles/:id", element: <ArticleDetails /> },
      ],
      { initialEntries: ["/login"] },
    );
    rendre(<RouterProvider router={router} />);

    // L'article s'ouvre avant la réponse : il part sans jeton.
    await remplirEtEnvoyer("jean.dupont@example.com", "motdepasse123");
    await act(() => router.navigate("/articles/1"));
    expect(await screen.findByText(ARTICLE.content)).toBeInTheDocument();
    livrer(reponse(200, JETONS_VALIDES));

    await waitFor(() =>
      expect(dernierAppel().entetes.Authorization).toBe(`Bearer ${JETONS_VALIDES.access}`),
    );
    expect(dernierAppel().url).toMatch(/\/articles\/1\/$/);
  });

  it("ramène à la page d'origine après la connexion", async () => {
    appelReseau.mockResolvedValue(reponse(200, JETONS_VALIDES));
    afficherFormulaire({ depuis: "/blog" });

    await remplirEtEnvoyer("jean.dupont@example.com", "motdepasse123");

    expect(await screen.findByText("Page du blog")).toBeInTheDocument();
  });

  // L'analyseur d'adresses lit `\` comme `/` et retire tabulations et sauts de ligne.
  it.each([
    "//exemple.com",
    "/\\exemple.com",
    "/\t/exemple.com",
    "/\n\\exemple.com",
  ])("ignore une origine qui sortirait du site : %j", async (depuis) => {
    appelReseau.mockResolvedValue(reponse(200, JETONS_VALIDES));
    afficherFormulaire({ depuis });

    await remplirEtEnvoyer("jean.dupont@example.com", "motdepasse123");

    expect(await screen.findByText("Page d'accueil")).toBeInTheDocument();
  });

  // La longueur minimale ne vaut qu'à la création : un compte du shell peut être plus court.
  it("envoie un mot de passe de moins de huit caractères", async () => {
    appelReseau.mockResolvedValue(reponse(200, JETONS_VALIDES));
    afficherFormulaire();

    await remplirEtEnvoyer("jean.dupont@example.com", "court12");

    expect(await screen.findByText("Page d'accueil")).toBeInTheDocument();
    expect(requeteEnvoyee().corps).toEqual({
      email: "jean.dupont@example.com",
      password: "court12",
    });
  });
});

describe("FormLogin : envoi en cours", () => {
  it("annonce l'attente et ferme le bouton jusqu'à la réponse", async () => {
    // Réponse retenue : le libellé d'attente ne s'affiche que pendant l'attente.
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValue(promesse);
    afficherFormulaire();

    await remplirEtEnvoyer("jean.dupont@example.com", "motdepasse123");

    expect(bouton()).toHaveTextContent("Veuillez patienter…");
    expect(bouton()).toBeDisabled();

    livrer(reponse(200, JETONS_VALIDES));
    expect(await screen.findByText("Page d'accueil")).toBeInTheDocument();
  });

  it("bloque la saisie pendant l'envoi", async () => {
    appelReseau.mockReturnValue(new Promise(() => {}));
    afficherFormulaire();

    await remplirEtEnvoyer("jean.dupont@example.com", "motdepasse123");

    expect(champEmail()).toBeDisabled();
    expect(champMotDePasse()).toBeDisabled();
  });
});

describe("FormLogin : navigation après la réponse", () => {
  it("ne ramène pas qui a quitté la page", async () => {
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValue(promesse);
    const router = afficherAvecHistorique(["/login"]);

    await remplirEtEnvoyer("jean.dupont@example.com", "motdepasse123");
    await act(() => router.navigate("/blog"));
    const livree = reponse(200, JETONS_VALIDES);
    livrer(livree);
    await waitFor(() => expect(livree.json).toHaveBeenCalled());
    await act(async () => {});

    expect(screen.getByText("Page du blog")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/blog");
  });

  it("remplace la connexion dans l'historique", async () => {
    appelReseau.mockResolvedValue(reponse(200, JETONS_VALIDES));
    const router = afficherAvecHistorique(["/blog", "/login"]);

    await remplirEtEnvoyer("jean.dupont@example.com", "motdepasse123");
    expect(await screen.findByText("Page d'accueil")).toBeInTheDocument();
    await act(() => router.navigate(-1));

    expect(router.state.location.pathname).toBe("/blog");
  });
});
