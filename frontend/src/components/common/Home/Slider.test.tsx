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

const NOMBRE_IMAGES = 4;

const { lecteur, ecouteurs, emettre, etat, api } = vi.hoisted(() => {
  const ecouteurs = new Map<string, Set<() => void>>();
  const etat = { rang: 0 };
  const emettre = (evenement: string) =>
    ecouteurs.get(evenement)?.forEach((ecouteur) => ecouteur());
  // Comme le vrai plugin : l'arrêt et la reprise sont annoncés par un événement.
  const lecteur = {
    play: vi.fn(() => emettre("autoplay:play")),
    stop: vi.fn(() => emettre("autoplay:stop")),
  };
  const api = {
    plugins: () => ({ autoplay: lecteur }),
    on: (evenement: string, ecouteur: () => void) => {
      const attendus = ecouteurs.get(evenement) ?? new Set();
      ecouteurs.set(evenement, attendus.add(ecouteur));
      return api;
    },
    off: (evenement: string, ecouteur: () => void) => {
      ecouteurs.get(evenement)?.delete(ecouteur);
      return api;
    },
    canScrollPrev: () => etat.rang > 0,
    canScrollNext: () => etat.rang < 3,
    selectedScrollSnap: () => etat.rang,
    // Embla n'avance pas au-delà des bords quand `loop` est faux.
    scrollPrev: () => {
      if (etat.rang > 0) etat.rang -= 1;
      emettre("select");
    },
    scrollNext: () => {
      if (etat.rang < 3) etat.rang += 1;
      emettre("select");
    },
  };
  return { lecteur, ecouteurs, emettre, etat, api };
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
  etat.rang = 0;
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
    act(() => emettre("autoplay:stop"));
    expect(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    ).toBeInTheDocument();

    act(() => emettre("autoplay:play"));
    expect(
      screen.getByRole("button", { name: "Mettre en pause" }),
    ).toBeInTheDocument();
  });

  it("garde la pause demandée quand la largeur change", () => {
    reduireLesAnimations(false);

    render(<Slider />);
    fireEvent.click(screen.getByRole("button", { name: "Mettre en pause" }));
    lecteur.stop.mockClear();

    // Le plugin relit `playOnInit` à la réinitialisation : il relance le défilement.
    act(() => {
      lecteur.play();
      emettre("reInit");
    });
    expect(lecteur.stop).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    );
    lecteur.stop.mockClear();
    act(() => emettre("reInit"));
    expect(lecteur.stop).not.toHaveBeenCalled();
  });

  it("relance la lecture demandée quand la largeur change", () => {
    reduireLesAnimations(true);

    render(<Slider />);
    fireEvent.click(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    );
    lecteur.play.mockClear();

    // Le plugin s'arrête à la destruction, puis `playOnInit` (faux) ne le relance pas.
    act(() => {
      lecteur.stop();
      emettre("reInit");
    });
    expect(lecteur.play).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Mettre en pause" }),
    ).toBeInTheDocument();
  });

  it("place la pause avant les flèches dans l'ordre du document", () => {
    reduireLesAnimations(false);

    render(<Slider />);

    const boutons = screen.getAllByRole("button");
    expect(
      boutons.map(
        (bouton) => bouton.getAttribute("aria-label") ?? bouton.textContent,
      ),
    ).toEqual(["Mettre en pause", "Slide précédente", "Slide suivante"]);
  });

  it("nomme le carrousel et n'expose que l'image montrée", () => {
    reduireLesAnimations(false);

    render(<Slider />);

    const carrousel = screen.getByRole("region", { name: "Galerie d'images" });
    expect(carrousel).toHaveAttribute("aria-roledescription", "carrousel");

    const images = screen.getAllByRole("group");
    expect(images).toHaveLength(1);
    expect(images[0]).toHaveAccessibleName(`1 sur ${NOMBRE_IMAGES}`);
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getAllByRole("group", { hidden: true })).toHaveLength(
      NOMBRE_IMAGES,
    );

    fireEvent.click(screen.getByRole("button", { name: "Slide suivante" }));
    expect(screen.getByRole("group")).toHaveAccessibleName(
      `2 sur ${NOMBRE_IMAGES}`,
    );
  });

  it("change d'image par les flèches", () => {
    reduireLesAnimations(false);

    render(<Slider />);
    const precedente = screen.getByRole("button", { name: "Slide précédente" });
    const suivante = screen.getByRole("button", { name: "Slide suivante" });
    expect(precedente).toHaveAttribute("aria-disabled", "true");
    expect(suivante).not.toHaveAttribute("aria-disabled", "true");

    for (let i = 0; i < NOMBRE_IMAGES - 1; i += 1) fireEvent.click(suivante);
    expect(screen.getByRole("group")).toHaveAccessibleName(
      `${NOMBRE_IMAGES} sur ${NOMBRE_IMAGES}`,
    );
    expect(suivante).toHaveAttribute("aria-disabled", "true");

    // Une flèche `disabled` perdrait le focus au bout : `aria-disabled` le garde.
    suivante.focus();
    fireEvent.click(suivante);
    expect(suivante).toHaveFocus();
    expect(screen.getByRole("group")).toHaveAccessibleName(
      `${NOMBRE_IMAGES} sur ${NOMBRE_IMAGES}`,
    );

    fireEvent.click(precedente);
    expect(screen.getByRole("group")).toHaveAccessibleName(
      `${NOMBRE_IMAGES - 1} sur ${NOMBRE_IMAGES}`,
    );
  });
});
