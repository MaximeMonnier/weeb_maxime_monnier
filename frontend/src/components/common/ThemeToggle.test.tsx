import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import { useTheme } from "../../hooks/useTheme";
import ThemeToggle from "./ThemeToggle";

function BoutonBranche() {
  const { isDark, toggleTheme } = useTheme();
  return <ThemeToggle isDark={isDark} onToggle={toggleTheme} />;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.classList.remove("dark");
});

describe("ThemeToggle", () => {
  it("un clic change le thème et le libellé", async () => {
    render(<BoutonBranche />);

    await userEvent.click(
      screen.getByRole("button", { name: "Activer le mode sombre" }),
    );

    expect(document.documentElement).toHaveClass("dark");
    expect(
      screen.getByRole("button", { name: "Activer le mode clair" }),
    ).toBeInTheDocument();
  });
});
