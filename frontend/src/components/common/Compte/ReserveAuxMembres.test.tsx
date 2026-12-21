import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@testing-library/jest-dom/vitest";

import ReserveAuxMembres from "./ReserveAuxMembres";
import { PageDeConnexion } from "../../../test/connexion";

afterEach(cleanup);

describe("ReserveAuxMembres", () => {
  it("ramène à la page d'origine après la connexion, paramètres compris", async () => {
    render(
      <MemoryRouter initialEntries={["/mes-articles?q=react"]}>
        <Routes>
          <Route
            path="/mes-articles"
            element={<ReserveAuxMembres action="pour retrouver vos articles" />}
          />
          <Route path="/login" element={<PageDeConnexion />} />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole("link", { name: "Connectez-vous" }));

    expect(screen.getByText("Retour vers /mes-articles?q=react")).toBeInTheDocument();
  });
});
