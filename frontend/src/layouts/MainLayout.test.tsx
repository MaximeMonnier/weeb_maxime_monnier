import { lazy } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import NotFound from "../pages/NotFound";
import MainLayout from "./MainLayout";

function PageQuiLeve(): never {
  throw new Error("rendu cassé");
}

const PageEnChargement = lazy(() => new Promise<never>(() => {}));
const PageNonChargee = lazy(() => Promise.reject(new Error("paquet absent")));

function rendreLeGabarit(adresse: string) {
  render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/casse" element={<PageQuiLeve />} />
          <Route path="/en-chargement" element={<PageEnChargement />} />
          <Route path="/non-chargee" element={<PageNonChargee />} />
          <Route path="/" element={<p>Accueil d'essai</p>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("MainLayout — garde-fou de rendu", () => {
  it("montre la page d'erreur et garde la navigation quand une page lève", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rendreLeGabarit("/casse");

    expect(
      screen.getByRole("heading", { level: 1, name: "Une erreur est survenue" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Navigation principale" }),
    ).toBeInTheDocument();
  });

  it("retire l'erreur quand l'adresse change", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rendreLeGabarit("/casse");

    await userEvent.click(
      within(screen.getByRole("main")).getByRole("link", {
        name: "Retour à l'accueil",
      }),
    );

    expect(screen.getByText("Accueil d'essai")).toBeInTheDocument();
    expect(screen.queryByText("Une erreur est survenue")).toBeNull();
  });

  it("annonce le chargement d'une page et garde la navigation", () => {
    rendreLeGabarit("/en-chargement");

    expect(screen.getByText("Chargement…")).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Navigation principale" }),
    ).toBeInTheDocument();
  });

  it("montre la page d'erreur quand le téléchargement d'une page échoue", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rendreLeGabarit("/non-chargee");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Une erreur est survenue" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Chargement…")).toBeNull();
  });

  it("rend toujours « Page introuvable » pour une adresse inconnue", () => {
    rendreLeGabarit("/inconnue");

    expect(screen.getByText("Page introuvable")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "404" }),
    ).toBeInTheDocument();
  });
});
