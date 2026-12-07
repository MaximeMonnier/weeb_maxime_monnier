import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

import { SCRIPTS_EN_LIGNE } from "../test/scriptEnLigne";
import { useTheme } from "./useTheme";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.documentElement.classList.remove("dark");
});

describe("useTheme", () => {
  it("n'écrit rien au montage : la préférence du système reste suivie", () => {
    renderHook(() => useTheme());

    expect(localStorage.getItem("theme")).toBeNull();
  });

  it("écrit le thème choisi au basculement", () => {
    const { result } = renderHook(() => useTheme());

    act(() => result.current.toggleTheme());

    expect(result.current.isDark).toBe(true);
    expect(localStorage.getItem("theme")).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  // Le hook écrit le choix, le script d'index.html le relit avant le premier rendu.
  it("le script d'index.html relit le thème enregistré", () => {
    const { result } = renderHook(() => useTheme());
    const lancerLeScript = (systemeSombre: boolean) => {
      vi.stubGlobal("matchMedia", () => ({ matches: systemeSombre }));
      document.documentElement.classList.remove("dark");
      new Function(SCRIPTS_EN_LIGNE[0])();
    };

    act(() => result.current.toggleTheme());
    lancerLeScript(false);
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    act(() => result.current.toggleTheme());
    lancerLeScript(true);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
