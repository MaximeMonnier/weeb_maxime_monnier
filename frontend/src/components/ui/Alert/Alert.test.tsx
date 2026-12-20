import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import Alert from "./Alert";

const page = (message: string | null) => (
  <>
    <button type="button">Ailleurs</button>
    <Alert ton="succes" message={message} focus />
  </>
);

afterEach(cleanup);

describe("ton", () => {
  it("annonce l'erreur par une région d'alerte", () => {
    render(<Alert ton="erreur" message="Échec." />);

    expect(screen.getByRole("alert")).toHaveTextContent("Échec.");
    expect(screen.getByRole("alert")).toHaveClass("form-alert-error");
  });

  it("annonce le succès par une région de statut", () => {
    render(<Alert ton="succes" message="C'est fait." />);

    expect(screen.getByRole("status")).toHaveTextContent("C'est fait.");
    expect(screen.getByRole("status")).toHaveClass("form-alert-success");
  });

  it("reste montée sans message", () => {
    render(<Alert ton="erreur" message={null} />);

    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });
});

it("laisse le focus à qui l'a placé ailleurs pendant l'attente", () => {
  const { rerender } = render(page(null));
  act(() => screen.getByRole("button").focus());

  rerender(page("C'est fait."));

  expect(screen.getByRole("button")).toHaveFocus();
});
