import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import PageLegale from "./PageLegale";

describe("PageLegale", () => {
  afterEach(cleanup);

  it("numérote les sections dans l'ordre de la liste et date la page", () => {
    render(
      <PageLegale
        titre="Page d'essai"
        introduction="Introduction"
        sections={[
          { titre: "Premier", contenu: "Texte un" },
          { titre: "Second", contenu: "Texte deux" },
        ]}
      />,
    );

    expect(screen.getByText("1. Premier")).toBeInTheDocument();
    expect(screen.getByText("2. Second")).toBeInTheDocument();
    expect(screen.getByText("Texte deux")).toBeInTheDocument();
    expect(screen.getByText(/Dernière mise à jour : .+\./)).toBeInTheDocument();
  });
});
