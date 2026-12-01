import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import { LIEN_BLOG } from "../../../lib/navigation";
import HeroBanner from "./HeroBanner";

// Un appel à l'action en `<button>` sans `onClick` ne casse ni build ni typage.

function rendreLaBanniere() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <HeroBanner />
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe("HeroBanner", () => {
  it("mène au blog par un lien, à la destination de lib/navigation", () => {
    rendreLaBanniere();

    expect(
      screen.getByRole("link", { name: "Découvrir les articles" }),
    ).toHaveAttribute("href", LIEN_BLOG.to);
  });

  it("ne rend aucun bouton, faute d'action à leur donner ici", () => {
    rendreLaBanniere();

    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("annonce le blog dans son titre et son texte", () => {
    rendreLaBanniere();

    const titre = screen.getByRole("heading", { level: 1 });
    expect(titre).toHaveTextContent("Explorez le Web sous toutes");
    expect(titre).toHaveTextContent("facettes");
    expect(
      screen.getByText("notre blog vous offre du contenu de qualité", {
        exact: false,
      }),
    ).toBeInTheDocument();
  });
});
