import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import Autoplay from "embla-carousel-autoplay";

import { reduireLesAnimations, reinitialiserEmbla } from "../../../test/embla";
import Slider from "./Slider";

const NOMBRE_IMAGES = 4;

vi.mock(
  "embla-carousel-react",
  async () => (await import("../../../test/embla")).module,
);
vi.mock(
  "embla-carousel-autoplay",
  async () => (await import("../../../test/embla")).moduleAutoplay,
);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  reinitialiserEmbla();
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

  it("annonce l'image montrée à l'arrêt seulement", () => {
    reduireLesAnimations(false);

    render(<Slider />);
    const images = screen.getByRole("group").parentElement;
    expect(images).toHaveAttribute("aria-live", "off");

    // Le focus clavier sur l'une ou l'autre flèche arrête le défilement.
    for (const nom of ["Slide suivante", "Slide précédente"]) {
      fireEvent.focus(screen.getByRole("button", { name: nom }));
      expect(images).toHaveAttribute("aria-live", "polite");
      fireEvent.click(
        screen.getByRole("button", { name: "Reprendre le défilement" }),
      );
      expect(images).toHaveAttribute("aria-live", "off");
    }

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
