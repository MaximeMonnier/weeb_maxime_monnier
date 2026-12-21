import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import About from "./About";

describe("About", () => {
  afterEach(cleanup);

  // Sans ses dimensions, l'image fait sauter le texte au chargement.
  it("donne à l'image de l'équipe sa largeur et sa hauteur", () => {
    render(<About />);

    const image = screen.getByRole("img");
    expect(image).toHaveAttribute("width", "1100");
    expect(image).toHaveAttribute("height", "661");
  });
});
