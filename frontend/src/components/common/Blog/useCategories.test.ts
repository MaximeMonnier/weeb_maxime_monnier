import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, waitFor } from "@testing-library/react";

import { useCategories } from "./useCategories";
import { DESIGN } from "../../../test/articles";
import {
  appelReseau,
  couperLeReseau,
  reponse,
} from "../../../test/reseau";
import { rangerLeCas, rendreLeHook } from "../../../test/rendu";

beforeEach(couperLeReseau);

afterEach(rangerLeCas);

describe("useCategories", () => {
  it("rend une liste vide quand la lecture échoue", async () => {
    appelReseau.mockResolvedValueOnce(reponse(500));
    const { result } = rendreLeHook(() => useCategories());
    expect(result.current).toBeNull();

    await waitFor(() => expect(result.current).toEqual([]));
  });

  it("ne relit pas les catégories au second montage", async () => {
    const lues = [DESIGN];
    appelReseau.mockResolvedValueOnce(reponse(200, lues));
    const premier = rendreLeHook(() => useCategories());
    expect(premier.result.current).toBeNull();
    await waitFor(() => expect(premier.result.current).toEqual(lues));
    premier.unmount();

    const second = rendreLeHook(() => useCategories());

    expect(second.result.current).toEqual(lues);
    expect(appelReseau).toHaveBeenCalledTimes(1);
  });

  it("relit les catégories au retour du réseau, si la lecture avait échoué", async () => {
    const lues = [DESIGN];
    const couperPuisRetablir = () =>
      act(() => {
        window.dispatchEvent(new Event("offline"));
        window.dispatchEvent(new Event("online"));
      });
    appelReseau
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue(reponse(200, lues));
    const { result } = rendreLeHook(() => useCategories());
    await waitFor(() => expect(result.current).toEqual([]));

    couperPuisRetablir();
    await waitFor(() => expect(result.current).toEqual(lues));
    couperPuisRetablir();

    expect(appelReseau).toHaveBeenCalledTimes(2);
  });
});
