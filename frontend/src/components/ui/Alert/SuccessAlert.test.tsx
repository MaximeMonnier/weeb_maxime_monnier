import { afterEach, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import SuccessAlert from "./SuccessAlert";

const page = (message: string | null) => (
  <>
    <button type="button">Ailleurs</button>
    <SuccessAlert message={message} focus />
  </>
);

afterEach(cleanup);

it("laisse le focus à qui l'a placé ailleurs pendant l'attente", () => {
  const { rerender } = render(page(null));
  act(() => screen.getByRole("button").focus());

  rerender(page("C'est fait."));

  expect(screen.getByRole("button")).toHaveFocus();
});
