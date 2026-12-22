import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import { saveTokens } from "../../../lib/tokens";
import { JETONS_VALIDES } from "../../../test/jetons";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  reponseDifferee,
  requeteEnvoyee,
  retablirLeReseau,
} from "../../../test/reseau";
import NavBar from "./NavBar";

function SondeDeChemin() {
  return <p data-testid="chemin">{useLocation().pathname}</p>;
}

function BoutonPrecedent() {
  const naviguer = useNavigate();
  return (
    <button type="button" onClick={() => naviguer(-1)}>
      Page précédente
    </button>
  );
}

function rendreLaBarre(adresse = "/") {
  render(
    <MemoryRouter initialEntries={["/about", adresse]} initialIndex={1}>
      <NavBar />
      <SondeDeChemin />
      <BoutonPrecedent />
    </MemoryRouter>,
  );
}

async function ouvrirLeMenu() {
  await userEvent.click(screen.getByRole("button", { name: "Ouvrir le menu" }));
  return screen.getByRole("button", { name: "Fermer le menu" });
}

// Sous jsdom, bloc desktop et menu mobile cohabitent : les doublons sont attendus.
function destinationsParLibelle(): Map<string, string[]> {
  const parLibelle = new Map<string, string[]>();

  for (const lien of screen.getByRole("navigation").querySelectorAll("a")) {
    const libelle = (
      lien.getAttribute("aria-label") ??
      lien.textContent ??
      ""
    ).trim();
    const destination = lien.getAttribute("href") ?? "";
    parLibelle.set(libelle, [...(parLibelle.get(libelle) ?? []), destination]);
  }

  return parLibelle;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("NavBar : visiteur", () => {
  it("sert la même destination des deux côtés pour un même libellé", () => {
    rendreLaBarre();
    const parLibelle = destinationsParLibelle();

    // Sans ce contrôle, un bloc vide laisserait la boucle passer à vide.
    expect(parLibelle.get("Se connecter")).toHaveLength(2);
    expect(parLibelle.get("Nous rejoindre")).toHaveLength(2);

    for (const [libelle, destinations] of parLibelle) {
      expect([...new Set(destinations)], `« ${libelle} »`).toHaveLength(1);
    }
  });

  it("mène à l'inscription", () => {
    rendreLaBarre();

    expect(destinationsParLibelle().get("Nous rejoindre")).toEqual([
      "/subscribe",
      "/subscribe",
    ]);
  });

  it("nomme le lien du logo par le texte qu'il affiche", () => {
    rendreLaBarre();

    expect(screen.getByRole("link", { name: /^weeb/ })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("ne propose pas de déconnexion", () => {
    rendreLaBarre();

    expect(screen.queryAllByText("Se déconnecter")).toHaveLength(0);
  });

  it("ne propose pas Mes articles", () => {
    rendreLaBarre();

    expect(screen.queryAllByText("Mes articles")).toHaveLength(0);
  });
});

describe("NavBar : menu mobile", () => {
  it("menu mobile : s'ouvre au clavier, puis se referme sur un lien", async () => {
    rendreLaBarre();
    // Le dernier lien « Blog » est celui du menu mobile, rendu après le bloc desktop.
    const lienDuMenu = screen.getAllByRole("link", { name: "Blog" }).at(-1)!;
    const ouvrir = screen.getByRole("button", { name: "Ouvrir le menu" });
    expect(ouvrir).toHaveAttribute("aria-expanded", "false");
    expect(lienDuMenu.closest("[inert]")).not.toBeNull();

    ouvrir.focus();
    await userEvent.keyboard("{Enter}");

    const fermer = screen.getByRole("button", { name: "Fermer le menu" });
    expect(fermer).toHaveAttribute("aria-expanded", "true");
    expect(lienDuMenu.closest("[inert]")).toBeNull();

    await userEvent.click(lienDuMenu);

    expect(
      screen.getByRole("button", { name: "Ouvrir le menu" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(lienDuMenu.closest("[inert]")).not.toBeNull();
  });

  it("se referme aussi sur le lien de la page affichée", async () => {
    rendreLaBarre("/blog");
    await ouvrirLeMenu();

    await userEvent.click(screen.getAllByRole("link", { name: "Blog" }).at(-1)!);

    expect(
      screen.getByRole("button", { name: "Ouvrir le menu" }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("annonce le menu qu'il ouvre", () => {
    rendreLaBarre();
    const ouvrir = screen.getByRole("button", { name: "Ouvrir le menu" });
    const lienDuMenu = screen.getAllByRole("link", { name: "Blog" }).at(-1)!;

    const menu = document.getElementById(ouvrir.getAttribute("aria-controls")!);

    expect(menu).not.toBeNull();
    expect(menu).toContainElement(lienDuMenu);
  });

  it("Échap ferme le menu et rend le focus au bouton", async () => {
    rendreLaBarre();
    await ouvrirLeMenu();
    screen.getAllByRole("link", { name: "Blog" }).at(-1)!.focus();

    await userEvent.keyboard("{Escape}");

    const ouvrir = screen.getByRole("button", { name: "Ouvrir le menu" });
    expect(ouvrir).toHaveAttribute("aria-expanded", "false");
    expect(ouvrir).toHaveFocus();
  });

  it("referme le menu au retour arrière", async () => {
    rendreLaBarre("/blog");
    await ouvrirLeMenu();

    await userEvent.click(screen.getByRole("button", { name: "Page précédente" }));

    expect(screen.getByTestId("chemin")).toHaveTextContent("/about");
    expect(
      screen.getByRole("button", { name: "Ouvrir le menu" }),
    ).toHaveAttribute("aria-expanded", "false");
  });
});

describe("NavBar : membre connecté", () => {
  it("remplace les deux jeux d'actions par une déconnexion", () => {
    saveTokens(JETONS_VALIDES);
    rendreLaBarre();

    expect(screen.getAllByText("Se déconnecter")).toHaveLength(2);
    expect(screen.queryAllByText("Se connecter")).toHaveLength(0);
    expect(screen.queryAllByText("Nous rejoindre")).toHaveLength(0);
  });

  it("propose Mes articles", () => {
    saveTokens(JETONS_VALIDES);
    rendreLaBarre();

    // Bloc desktop et menu mobile : un lien de chaque côté, même destination.
    expect(destinationsParLibelle().get("Mes articles")).toEqual([
      "/mes-articles",
      "/mes-articles",
    ]);
  });

  it("marque Mes articles actif dans les deux menus", () => {
    saveTokens(JETONS_VALIDES);
    rendreLaBarre("/mes-articles");

    const liens = screen.getAllByRole("link", { name: "Mes articles" });
    expect(liens).toHaveLength(2);
    for (const lien of liens) {
      expect(lien).toHaveClass("active");
    }
  });

  describe("déconnexion", () => {
    beforeEach(couperLeReseau);
    afterEach(retablirLeReseau);

    it("déconnecte depuis le menu mobile", async () => {
      appelReseau.mockResolvedValue(reponse(200));
      saveTokens(JETONS_VALIDES);
      rendreLaBarre();

      await userEvent.click(screen.getByRole("button", { name: "Ouvrir le menu" }));
      // Le dernier bouton est celui du menu mobile, rendu après le bloc desktop.
      await userEvent.click(
        screen.getAllByRole("button", { name: "Se déconnecter" }).at(-1)!,
      );

      await waitFor(() => expect(localStorage.getItem("access")).toBeNull());
      expect(requeteEnvoyee()).toMatchObject({
        url: expect.stringMatching(/\/auth\/logout\/$/),
        corps: { refresh: JETONS_VALIDES.refresh },
      });
      expect(await screen.findAllByText("Se connecter")).toHaveLength(2);
      expect(
        screen.getByRole("button", { name: "Ouvrir le menu" }),
      ).toHaveAttribute("aria-expanded", "false");
    });

    it("ne ramène pas qui a changé de page avant la réponse", async () => {
      const { promesse, livrer } = reponseDifferee();
      appelReseau.mockReturnValue(promesse);
      saveTokens(JETONS_VALIDES);
      rendreLaBarre("/mes-articles");

      await userEvent.click(screen.getAllByRole("button", { name: "Se déconnecter" })[0]);
      expect(screen.getByTestId("chemin")).toHaveTextContent(/^\/$/);
      await userEvent.click(screen.getAllByRole("link", { name: "Blog" })[0]);
      livrer(reponse(200));

      expect(await screen.findAllByText("Se connecter")).toHaveLength(2);
      expect(screen.getByTestId("chemin")).toHaveTextContent("/blog");
    });
  });
});
