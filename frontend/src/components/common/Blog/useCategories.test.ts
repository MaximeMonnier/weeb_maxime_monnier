import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";

import { useCategories } from "./useCategories";
import {
  appelReseau,
  couperLeReseau,
  reponse,
  retablirLeReseau,
} from "../../../test/reseau";

beforeEach(couperLeReseau);

afterEach(() => {
  cleanup();
  retablirLeReseau();
});

describe("useCategories", () => {
  it("rend la liste lue", async () => {
    const lues = [{ name: "Design", slug: "design" }];
    appelReseau.mockResolvedValueOnce(reponse(200, lues));
    const { result } = renderHook(() => useCategories());
    expect(result.current).toBeNull();

    await waitFor(() => expect(result.current).toEqual(lues));
  });

  it("rend une liste vide quand la lecture échoue", async () => {
    appelReseau.mockResolvedValueOnce(reponse(500));
    const { result } = renderHook(() => useCategories());
    expect(result.current).toBeNull();

    await waitFor(() => expect(result.current).toEqual([]));
  });
});
