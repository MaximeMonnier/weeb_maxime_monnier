import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import Autoplay from "embla-carousel-autoplay";

import Slider from "./Slider";

// jsdom n'a pas `ResizeObserver` : sans ces deux doublures, Embla ne s'initialise pas.
vi.mock("embla-carousel-react", () => ({
  default: () => [() => {}, undefined],
}));
vi.mock("embla-carousel-autoplay", () => ({
  default: vi.fn(() => ({
    name: "autoplay",
    options: {},
    init() {},
    destroy() {},
  })),
}));

function reduireLesAnimations(reduites: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduites && query === "(prefers-reduced-motion: reduce)",
    })),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(Autoplay).mockClear();
});

describe("Slider", () => {
  it("n'avance pas seul sous la réduction des animations", () => {
    reduireLesAnimations(true);

    render(<Slider />);

    expect(Autoplay).toHaveBeenCalledWith(
      expect.objectContaining({
        playOnInit: false,
        // Sans lui, la sortie du survol relance le défilement, pause comprise.
        stopOnInteraction: true,
        stopOnMouseEnter: true,
        stopOnFocusIn: true,
      }),
    );
    expect(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    ).toBeInTheDocument();
  });

  it("se met en pause par un bouton", () => {
    reduireLesAnimations(false);

    render(<Slider />);
    fireEvent.click(screen.getByRole("button", { name: "Mettre en pause" }));

    expect(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    ).toBeInTheDocument();
  });
});
