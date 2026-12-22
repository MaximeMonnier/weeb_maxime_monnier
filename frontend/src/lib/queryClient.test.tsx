import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, waitFor } from "@testing-library/react";
import { onlineManager, useMutation, useQuery } from "@tanstack/react-query";

import { apiFetch } from "./api";
import { appelReseau, couperLeReseau } from "../test/reseau";
import { rangerLeCas, rendreLeHook } from "../test/rendu";

const useLecture = () =>
  useQuery({ queryKey: ["lecture"], queryFn: () => apiFetch<unknown>("/articles/") });
const useSuppression = () =>
  useMutation({ mutationFn: () => apiFetch<null>("/articles/1/", { method: "DELETE" }) });

beforeEach(() => {
  couperLeReseau();
  appelReseau.mockRejectedValue(new TypeError("Failed to fetch"));
  onlineManager.setOnline(false);
});

afterEach(() => {
  rangerLeCas();
  onlineManager.setOnline(true);
});

describe("queryClient hors connexion", () => {
  it("met une lecture en erreur au lieu de l'attendre en pause", async () => {
    const { result } = rendreLeHook(useLecture);

    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("refuse une suppression tout de suite", async () => {
    const { result } = rendreLeHook(useSuppression);

    act(() => result.current.mutate());

    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("ne fait rien repartir au retour du réseau", async () => {
    const { result } = rendreLeHook(() => ({
      lecture: useLecture(),
      suppression: useSuppression(),
    }));
    act(() => result.current.suppression.mutate());
    await act(async () => {});
    const partis = appelReseau.mock.calls.length;

    await act(async () => onlineManager.setOnline(true));

    expect(appelReseau).toHaveBeenCalledTimes(partis);
  });
});
