import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, waitFor } from "@testing-library/react";

import { useCategories } from "./useCategories";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  retablirLeReseau,
} from "../../../test/reseau";
import { rendreLeHook } from "../../../test/rendu";

beforeEach(couperLeReseau);

afterEach(() => {
  cleanup();
  retablirLeReseau();
});

describe("useCategories", () => {
  it("rend la liste lue", async () => {
    const lues = [{ name: "Design", slug: "design" }];
    appelReseau.mockResolvedValueOnce(reponse(200, lues));
    const { result } = rendreLeHook(() => useCategories());
    expect(result.current).toBeNull();

    await waitFor(() => expect(result.current).toEqual(lues));
  });

  it("rend une liste vide quand la lecture échoue", async () => {
    appelReseau.mockResolvedValueOnce(reponse(500));
    const { result } = rendreLeHook(() => useCategories());
    expect(result.current).toBeNull();

    await waitFor(() => expect(result.current).toEqual([]));
  });

  it("ne relit pas les catégories au second montage", async () => {
    const lues = [{ name: "Design", slug: "design" }];
    appelReseau.mockResolvedValueOnce(reponse(200, lues));
    const premier = rendreLeHook(() => useCategories());
    await waitFor(() => expect(premier.result.current).toEqual(lues));
    premier.unmount();

    const second = rendreLeHook(() => useCategories());

    expect(second.result.current).toEqual(lues);
    expect(appelReseau).toHaveBeenCalledTimes(1);
  });
});
