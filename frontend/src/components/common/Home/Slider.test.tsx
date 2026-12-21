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

type OptionsEmbla = { watchResize?: (api: unknown) => boolean };

const { lecteur, ecouteurs, etat, api, changerDeLargeur } = vi.hoisted(() => {
  const ecouteurs = new Map<string, Set<() => void>>();
  const etat = {
    rang: 0,
    enLecture: false,
    playOnInit: false,
    options: undefined as OptionsEmbla | undefined,
  };
  const emettre = (evenement: string) =>
    ecouteurs.get(evenement)?.forEach((ecouteur) => ecouteur());
  // Comme le vrai plugin : un événement part quand l'état change, et seulement alors.
  const basculer = (enLecture: boolean) => {
    if (etat.enLecture === enLecture) return;
    etat.enLecture = enLecture;
    emettre(enLecture ? "autoplay:play" : "autoplay:stop");
  };
  const lecteur = {
    play: vi.fn(() => basculer(true)),
    stop: vi.fn(() => basculer(false)),
    isPlaying: () => etat.enLecture,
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
  // Comme Embla : `watchResize`, puis le plugin se détruit et relit `playOnInit`, puis `reInit`.
  const changerDeLargeur = () => {
    if (etat.options?.watchResize?.(api) === false) {
      throw new Error("Embla ignorerait ce changement de largeur");
    }
    basculer(false);
    basculer(etat.playOnInit);
    emettre("reInit");
  };
  return { lecteur, ecouteurs, etat, api, changerDeLargeur };
});

// jsdom n'a pas `ResizeObserver` : sans ces deux doublures, Embla ne s'initialise pas.
vi.mock("embla-carousel-react", () => ({
  default: (options: OptionsEmbla) => {
    etat.options = options;
    return [() => {}, api];
  },
}));
vi.mock("embla-carousel-autoplay", () => ({
  default: vi.fn(({ playOnInit }: { playOnInit: boolean }) => {
    etat.playOnInit = playOnInit;
    etat.enLecture = playOnInit;
    return { name: "autoplay", options: {}, init() {}, destroy() {} };
  }),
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

  it("annonce l'arrêt du défilement venu du plugin", () => {
    reduireLesAnimations(false);

    render(<Slider />);
    act(() => lecteur.stop());
    expect(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    ).toBeInTheDocument();

    act(() => lecteur.play());
    expect(
      screen.getByRole("button", { name: "Mettre en pause" }),
    ).toBeInTheDocument();
  });

  it("garde la pause demandée quand la largeur change", () => {
    reduireLesAnimations(false);

    render(<Slider />);
    act(changerDeLargeur);
    expect(lecteur.isPlaying()).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Mettre en pause" }));
    act(changerDeLargeur);

    expect(lecteur.isPlaying()).toBe(false);
    expect(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    ).toBeInTheDocument();
  });

  it("garde l'arrêt venu d'un geste quand la largeur change", () => {
    reduireLesAnimations(false);

    render(<Slider />);
    fireEvent.focus(screen.getByRole("button", { name: "Slide suivante" }));
    act(changerDeLargeur);
    expect(lecteur.isPlaying()).toBe(false);

    // Un glissement après une reprise au bouton : le dernier arrêt l'emporte.
    fireEvent.click(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    );
    act(() => lecteur.stop());
    act(changerDeLargeur);
    expect(lecteur.isPlaying()).toBe(false);
    expect(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    ).toBeInTheDocument();
  });

  it("relance la lecture demandée quand la largeur change", () => {
    reduireLesAnimations(true);

    render(<Slider />);
    fireEvent.click(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    );
    act(changerDeLargeur);

    expect(lecteur.isPlaying()).toBe(true);
    expect(
      screen.getByRole("button", { name: "Mettre en pause" }),
    ).toBeInTheDocument();
  });

  it("annonce l'image montrée à l'arrêt seulement", () => {
    reduireLesAnimations(false);

    render(<Slider />);
    const images = screen.getByRole("group").parentElement;
    expect(images).toHaveAttribute("aria-live", "off");

    // Un clic sans focus, comme dans Safari.
    fireEvent.click(screen.getByRole("button", { name: "Slide suivante" }));
    expect(images).toHaveAttribute("aria-live", "polite");

    fireEvent.click(
      screen.getByRole("button", { name: "Reprendre le défilement" }),
    );
    expect(images).toHaveAttribute("aria-live", "off");
    fireEvent.click(screen.getByRole("button", { name: "Slide précédente" }));
    expect(images).toHaveAttribute("aria-live", "polite");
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

  it("ne charge d'emblée que la première image", () => {
    reduireLesAnimations(false);

    render(<Slider />);

    const images = screen.getAllByRole("img", { hidden: true });
    expect(images).toHaveLength(NOMBRE_IMAGES);
    expect(images[0]).not.toHaveAttribute("loading");
    for (const image of images.slice(1)) {
      expect(image).toHaveAttribute("loading", "lazy");
    }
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
    // L'icône pâlit, pas le bouton : son contour de focus pâlirait avec lui.
    expect(suivante).toHaveClass("aria-disabled:*:opacity-50");
    expect(suivante).not.toHaveClass("aria-disabled:opacity-50");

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
