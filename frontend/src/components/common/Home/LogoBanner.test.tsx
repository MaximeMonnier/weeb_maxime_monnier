import { afterEach, describe, expect, it } from "vitest";
import {
  cleanup,
  fireEvent,
  isInaccessible,
  render,
  screen,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import LogoBanner from "./LogoBanner";

// Bandeau rendu deux fois pour boucler : la copie est masquée en entier, et chaque logo l'est aussi, le texte nommant déjà la marque.

const MARQUES = ["SmartFinder", "Zoomerr", "SHELLS", "WAVES", "ArtVenue"];

afterEach(cleanup);

describe("LogoBanner", () => {
  it.each(MARQUES)("affiche %s dans les deux copies du bandeau", (marque) => {
    render(<LogoBanner />);

    expect(screen.getAllByText(marque)).toHaveLength(2);
  });

  it.each(MARQUES)("n'expose %s qu'une fois aux lecteurs d'écran", (marque) => {
    render(<LogoBanner />);

    const exposes = screen
      .getAllByText(marque)
      .filter((element) => !isInaccessible(element));

    expect(exposes).toHaveLength(1);
  });

  it("masque chaque logo aux lecteurs d'écran, que le texte nomme déjà", () => {
    const { container } = render(<LogoBanner />);

    const logos = Array.from(container.querySelectorAll("svg"));
    expect(logos).toHaveLength(MARQUES.length * 2);
    expect(logos.filter((logo) => !isInaccessible(logo))).toEqual([]);
  });

  it("met le bandeau en pause puis le relance", () => {
    const { container } = render(<LogoBanner />);
    const piste = container.querySelector(".marquee-track");
    expect(piste).not.toHaveClass("en-pause");

    fireEvent.click(screen.getByRole("button", { name: "Mettre en pause" }));
    expect(piste).toHaveClass("en-pause");

    fireEvent.click(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    );
    expect(piste).not.toHaveClass("en-pause");
    expect(
      screen.getByRole("button", { name: "Mettre en pause" }),
    ).toBeInTheDocument();
  });

  it("nomme la section du bandeau", () => {
    render(<LogoBanner />);

    expect(
      screen.getByRole("region", { name: "Bandeau des marques" }),
    ).toBeInTheDocument();
  });

  it("dessine chaque logo à la couleur du texte", () => {
    const { container } = render(<LogoBanner />);

    // Une couleur écrite en dur (le blanc d'origine) disparaît sur le fond clair.
    expect(container.querySelectorAll("svg")).toHaveLength(MARQUES.length * 2);
    const remplissages = Array.from(container.querySelectorAll("[fill]")).map(
      (element) => element.getAttribute("fill"),
    );
    expect(
      remplissages.filter(
        (fill) => fill !== "none" && fill !== "currentColor",
      ),
    ).toEqual([]);
  });
});
