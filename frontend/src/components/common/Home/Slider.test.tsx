import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import Autoplay from "embla-carousel-autoplay";

import Slider from "./Slider";

const { lecteur, ecouteurs, api } = vi.hoisted(() => {
  const lecteur = { play: vi.fn(), stop: vi.fn() };
  const ecouteurs = new Map<string, () => void>();
  const api = {
    plugins: () => ({ autoplay: lecteur }),
    on: (evenement: string, ecouteur: () => void) => {
      ecouteurs.set(evenement, ecouteur);
      return api;
    },
    off: (evenement: string) => {
      ecouteurs.delete(evenement);
      return api;
    },
    canScrollPrev: () => false,
    canScrollNext: () => true,
    scrollPrev: () => {},
    scrollNext: () => {},
  };
  return { lecteur, ecouteurs, api };
});

// jsdom n'a pas `ResizeObserver` : sans ces deux doublures, Embla ne s'initialise pas.
vi.mock("embla-carousel-react", () => ({
  default: () => [() => {}, api],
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
  lecteur.play.mockClear();
  lecteur.stop.mockClear();
  ecouteurs.clear();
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
    expect(Autoplay).toHaveBeenCalledWith(
      expect.objectContaining({ playOnInit: true }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Mettre en pause" }));
    expect(lecteur.stop).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    );
    expect(lecteur.play).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Mettre en pause" }),
    ).toBeInTheDocument();
  });

  it("s'arrête quand une flèche prend le focus", () => {
    reduireLesAnimations(false);

    render(<Slider />);
    fireEvent.focus(screen.getByRole("button", { name: "Slide suivante" }));

    expect(lecteur.stop).toHaveBeenCalledTimes(1);
  });

  it("annonce l'arrêt du défilement venu du plugin", () => {
    reduireLesAnimations(false);

    render(<Slider />);
    act(() => ecouteurs.get("autoplay:stop")?.());
    expect(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    ).toBeInTheDocument();

    act(() => ecouteurs.get("autoplay:play")?.());
    expect(
      screen.getByRole("button", { name: "Mettre en pause" }),
    ).toBeInTheDocument();
  });
});
