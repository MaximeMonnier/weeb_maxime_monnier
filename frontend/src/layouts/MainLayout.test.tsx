import { lazy, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import MainLayout from "./MainLayout";
import EnAttente from "../components/ui/Attente/EnAttente";
import { ETAT_FILTRE } from "../lib/navigation";
import { rangerLeCasEtLeStockage, rendre } from "../test/rendu";

function PageQuiLeve(): never {
  throw new Error("rendu cassé");
}

let accueilCasse = false;

function Accueil() {
  if (accueilCasse) throw new Error("accueil cassé");
  return (
    <>
      <p>Accueil d'essai</p>
      <Link to="/ailleurs">Aller ailleurs</Link>
      <Link to="/">Même adresse</Link>
      <Link to="/?q=essai" state={ETAT_FILTRE}>
        Chercher
      </Link>
      <Link to="/">Toute la liste</Link>
      <Link to="/en-chargement">Aller au chargement</Link>
    </>
  );
}

function Ailleurs() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      Reculer
    </button>
  );
}

function DeuxAttentes() {
  const [premiere, setPremiere] = useState(true);
  const [seconde, setSeconde] = useState(true);
  return (
    <>
      {premiere && <EnAttente />}
      {seconde && <EnAttente />}
      <button type="button" onClick={() => setPremiere(false)}>
        Finir la première
      </button>
      <button type="button" onClick={() => setSeconde(false)}>
        Finir la seconde
      </button>
    </>
  );
}

const PageEnChargement = lazy(() => new Promise<never>(() => {}));
const PageNonChargee = lazy(() => Promise.reject(new Error("paquet absent")));

function rendreLeGabarit(adresse: string) {
  rendre(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/casse" element={<PageQuiLeve />} />
          <Route path="/en-chargement" element={<PageEnChargement />} />
          <Route path="/non-chargee" element={<PageNonChargee />} />
          <Route path="/ailleurs" element={<Ailleurs />} />
          <Route path="/deux-attentes" element={<DeuxAttentes />} />
          <Route path="/" element={<Accueil />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

// jsdom n'a pas `scrollTo` : sans espion, chaque changement de page l'afficherait en « Not implemented ».
let defiler: MockInstance<typeof window.scrollTo>;

beforeEach(() => {
  defiler = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => {
  rangerLeCasEtLeStockage();
  accueilCasse = false;
  vi.restoreAllMocks();
});

describe("MainLayout : garde-fou de rendu", () => {
  it("montre la page d'erreur et garde la navigation quand une page lève", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rendreLeGabarit("/casse");

    expect(
      screen.getByRole("heading", { level: 1, name: "Une erreur est survenue" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Navigation principale" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Une erreur est survenue · Weeb");
  });

  it("retire l'erreur au clic suivant, même vers la même adresse", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    accueilCasse = true;
    rendreLeGabarit("/");
    expect(screen.getByText("Une erreur est survenue")).toBeInTheDocument();

    accueilCasse = false;
    await userEvent.click(
      within(screen.getByRole("main")).getByRole("link", {
        name: "Retour à l'accueil",
      }),
    );

    expect(screen.getByText("Accueil d'essai")).toBeInTheDocument();
    expect(screen.queryByText("Une erreur est survenue")).toBeNull();
  });

  it("annonce le chargement à chaque changement de page", async () => {
    rendreLeGabarit("/en-chargement");

    expect(screen.getByRole("status")).toHaveTextContent("Chargement…");
    expect(
      screen.getByRole("navigation", { name: "Navigation principale" }),
    ).toBeInTheDocument();

    cleanup();
    rendreLeGabarit("/");
    // Le même élément avant et après : une région live apparue avec son texte n'est pas annoncée.
    const annonce = screen.getByRole("status");
    expect(annonce).toBeEmptyDOMElement();

    await userEvent.click(
      screen.getByRole("link", { name: "Aller au chargement" }),
    );

    expect(screen.getByRole("status")).toBe(annonce);
    expect(annonce).toHaveTextContent("Chargement…");
    expect(screen.queryByText("Accueil d'essai")).toBeNull();
  });

  it("annonce l'attente jusqu'à la fin de la dernière", async () => {
    rendreLeGabarit("/deux-attentes");
    const annonce = screen.getByRole("status");
    expect(annonce).toHaveTextContent("Chargement…");

    await userEvent.click(screen.getByRole("button", { name: "Finir la première" }));
    expect(annonce).toHaveTextContent("Chargement…");

    await userEvent.click(screen.getByRole("button", { name: "Finir la seconde" }));
    expect(annonce).toBeEmptyDOMElement();
  });

  it("montre la page d'erreur quand le téléchargement d'une page échoue", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rendreLeGabarit("/non-chargee");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Une erreur est survenue" }),
    ).toBeInTheDocument();
    // L'annonce se vide dans un effet, après l'affichage de l'erreur.
    await waitFor(() => expect(screen.queryByText("Chargement…")).toBeNull());
  });
});

describe("MainLayout : défilement et focus", () => {
  it("remonte en haut et donne le focus au contenu", async () => {
    rendreLeGabarit("/");
    expect(defiler).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("link", { name: "Aller ailleurs" }));

    expect(defiler).toHaveBeenCalledExactlyOnceWith(0, 0);
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("remonte aussi au clic vers l'adresse courante", async () => {
    rendreLeGabarit("/");

    await userEvent.click(screen.getByRole("link", { name: "Même adresse" }));

    expect(defiler).toHaveBeenCalledExactlyOnceWith(0, 0);
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("ne bouge pas quand un filtre change la recherche de l'adresse", async () => {
    rendreLeGabarit("/");

    await userEvent.click(screen.getByRole("link", { name: "Chercher" }));

    expect(defiler).not.toHaveBeenCalled();
    expect(screen.getByRole("main")).not.toHaveFocus();
  });

  it("remonte quand un lien quitte une page filtrée", async () => {
    rendreLeGabarit("/?q=essai");

    await userEvent.click(screen.getByRole("link", { name: "Toute la liste" }));

    expect(defiler).toHaveBeenCalledExactlyOnceWith(0, 0);
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("ne bouge pas au retour arrière", async () => {
    rendreLeGabarit("/");
    await userEvent.click(screen.getByRole("link", { name: "Aller ailleurs" }));
    expect(defiler).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("button", { name: "Reculer" }));

    expect(screen.getByText("Accueil d'essai")).toBeInTheDocument();
    expect(defiler).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("main")).not.toHaveFocus();
  });
});
