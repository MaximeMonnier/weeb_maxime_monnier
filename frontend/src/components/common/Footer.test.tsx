import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import { saveTokens } from "../../lib/tokens";
import { JETONS_VALIDES } from "../../test/jetons";
import { routesDeLApp } from "../../test/routes";
import { rangerLeCasEtLeStockage } from "../../test/rendu";
import NavBar from "./Navigation/NavBar";
import Footer from "./Footer";

function rendreLePiedDePage() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Footer />
      <Routes>
        <Route path="/blog" element={<p>Page du blog</p>} />
        {/* Évite l'avertissement de React Router sur `/` à chaque cas. */}
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>,
  );
}

function liensDuPiedDePage() {
  const liens = [...screen.getByRole("contentinfo").querySelectorAll("a")];
  return {
    internes: liens.filter((a) => a.getAttribute("href")?.startsWith("/")),
    externes: liens.filter((a) => !a.getAttribute("href")?.startsWith("/")),
  };
}

function verifierLesRoutesDuPiedDePage() {
  const { internes } = liensDuPiedDePage();
  expect(internes.length).toBeGreaterThan(0);

  for (const lien of internes) {
    expect(routesDeLApp()).toContain(lien.getAttribute("href"));
  }
}

function rendreLEnTeteEtLePiedDePage() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <NavBar />
      <Footer />
    </MemoryRouter>,
  );
}

// Logo (`aria-label`) écarté ; les doublons restent, comptés.
function libellesParDestination(): Map<string, string[]> {
  const parDestination = new Map<string, string[]>();

  for (const lien of document.querySelectorAll("a")) {
    if (lien.hasAttribute("aria-label")) continue;

    const destination = lien.getAttribute("href") ?? "";
    const libelle = (lien.textContent ?? "").trim();
    parDestination.set(destination, [
      ...(parDestination.get(destination) ?? []),
      libelle,
    ]);
  }

  return parDestination;
}

function navigationDuPiedDePage() {
  return screen.getByRole("navigation", { name: "Navigation du pied de page" });
}

afterEach(rangerLeCasEtLeStockage);

describe("Footer : liens internes", () => {
  it("ne mène qu'à des routes déclarées par l'application", () => {
    rendreLePiedDePage();

    verifierLesRoutesDuPiedDePage();
  });

  it("navigue sans recharger l'application", async () => {
    rendreLePiedDePage();

    await userEvent.click(screen.getByRole("link", { name: "Blog" }));

    expect(screen.getByText("Page du blog")).toBeInTheDocument();
  });
});

describe("Footer : sans lien extérieur", () => {
  it("ne mène à aucun site extérieur", () => {
    rendreLePiedDePage();

    const { internes, externes } = liensDuPiedDePage();
    expect(internes.length).toBeGreaterThan(0);
    expect(externes).toHaveLength(0);
  });
});

describe("Footer : visiteur", () => {
  it("propose les trois entrées de compte", () => {
    rendreLePiedDePage();

    expect(screen.getByRole("link", { name: "Se connecter" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(
      screen.getByRole("link", { name: "Nous rejoindre" }),
    ).toHaveAttribute("href", "/subscribe");
    expect(
      screen.getByRole("link", { name: "Mot de passe oublié" }),
    ).toHaveAttribute("href", "/forgot-password");
  });
});

describe("Footer : membre connecté", () => {
  it("remplace les entrées du visiteur par la gestion du compte", () => {
    saveTokens(JETONS_VALIDES);
    rendreLePiedDePage();

    for (const libelle of ["Se connecter", "Nous rejoindre", "Mot de passe oublié"]) {
      expect(screen.queryByRole("link", { name: libelle })).toBeNull();
    }

    expect(
      screen.getByRole("link", { name: "Changer mon mot de passe" }),
    ).toHaveAttribute("href", "/change-password");
    expect(
      screen.getByRole("link", { name: "Supprimer mon compte" }),
    ).toHaveAttribute("href", "/delete-account");

    expect(screen.getByRole("link", { name: "Blog" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Contact" })).toBeInTheDocument();
  });

  it("ne mène qu'à des routes déclarées, une fois connecté", () => {
    saveTokens(JETONS_VALIDES);
    rendreLePiedDePage();

    verifierLesRoutesDuPiedDePage();
  });
});

describe("Footer : accord avec l'en-tête", () => {
  it("annonce sa navigation en français", () => {
    rendreLePiedDePage();

    expect(navigationDuPiedDePage()).toBeInTheDocument();
  });

  it("nomme comme le menu une destination servie des deux côtés", () => {
    rendreLEnTeteEtLePiedDePage();
    const parDestination = libellesParDestination();

    // Trois exemplaires : menu desktop, menu mobile et pied de page.
    for (const destination of [
      "/blog",
      "/about",
      "/contact",
      "/login",
      "/subscribe",
    ]) {
      expect(parDestination.get(destination), destination).toHaveLength(3);
    }

    for (const [destination, libelles] of parDestination) {
      expect([...new Set(libelles)], `« ${destination} »`).toHaveLength(1);
    }
  });
});
