import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import Autoplay from "embla-carousel-autoplay";

import {
  changerDeLargeur,
  lecteur,
  reduireLesAnimations,
  reinitialiserEmbla,
} from "../test/embla";
import { useCarrousel } from "./useCarrousel";

vi.mock("embla-carousel-react", async () => (await import("../test/embla")).module);
vi.mock(
  "embla-carousel-autoplay",
  async () => (await import("../test/embla")).moduleAutoplay,
);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  reinitialiserEmbla();
});

describe("useCarrousel", () => {
  it("se met en pause par un bouton", () => {
    reduireLesAnimations(false);

    const { result } = renderHook(() => useCarrousel());
    expect(Autoplay).toHaveBeenCalledWith(
      expect.objectContaining({ playOnInit: true }),
    );

    act(() => result.current.basculerPause());
    expect(lecteur.stop).toHaveBeenCalledTimes(1);

    act(() => result.current.basculerPause());
    expect(lecteur.play).toHaveBeenCalledTimes(1);
    expect(result.current.enPause).toBe(false);
  });

  it("annonce l'arrêt du défilement venu du plugin", () => {
    reduireLesAnimations(false);

    const { result } = renderHook(() => useCarrousel());
    act(() => lecteur.stop());
    expect(result.current.enPause).toBe(true);

    act(() => lecteur.play());
    expect(result.current.enPause).toBe(false);
  });

  it("garde la pause demandée quand la largeur change", () => {
    reduireLesAnimations(false);

    const { result } = renderHook(() => useCarrousel());
    act(changerDeLargeur);
    expect(lecteur.isPlaying()).toBe(true);

    act(() => result.current.basculerPause());
    act(changerDeLargeur);

    expect(lecteur.isPlaying()).toBe(false);
    expect(result.current.enPause).toBe(true);
  });

  it("garde l'arrêt venu d'un geste quand la largeur change", () => {
    reduireLesAnimations(false);

    const { result } = renderHook(() => useCarrousel());
    act(() => result.current.arreter());
    act(changerDeLargeur);
    expect(lecteur.isPlaying()).toBe(false);

    // Un glissement après une reprise au bouton : le dernier arrêt l'emporte.
    act(() => result.current.basculerPause());
    act(() => lecteur.stop());
    act(changerDeLargeur);
    expect(lecteur.isPlaying()).toBe(false);
    expect(result.current.enPause).toBe(true);
  });

  it("relance la lecture demandée quand la largeur change", () => {
    reduireLesAnimations(true);

    const { result } = renderHook(() => useCarrousel());
    act(() => result.current.basculerPause());
    act(changerDeLargeur);

    expect(lecteur.isPlaying()).toBe(true);
    expect(result.current.enPause).toBe(false);
  });
});
