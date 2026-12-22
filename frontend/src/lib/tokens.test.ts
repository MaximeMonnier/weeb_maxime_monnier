import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryObserver } from "@tanstack/react-query";

import { JETONS_RENOUVELES, JETONS_VALIDES, jetonFactice } from "../test/jetons";

const DEUX_HEURES = 7_200_000;

// Un module neuf par cas : le membre retenu au chargement est ce qui se teste.
async function chargerLaPage() {
  vi.resetModules();
  return { ...(await import("./tokens")), ...(await import("./queryClient")) };
}

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe("tokens : écriture", () => {
  // Un autre onglet relit la session dès l'événement du refresh : l'écart doit déjà y être.
  it("écrit l'écart d'horloge avant les jetons", async () => {
    const { saveTokens } = await chargerLaPage();
    const ecrire = vi.spyOn(Storage.prototype, "setItem");

    saveTokens(JETONS_VALIDES);

    const cles = ecrire.mock.calls.map(([cle]) => cle);
    ecrire.mockRestore();
    expect(cles).toEqual(["horloge_decalage", "access", "refresh"]);
  });
});

describe("tokens : le membre retenu", () => {
  it("ne prend pas une session ouverte avant le chargement pour un nouveau membre", async () => {
    localStorage.setItem("access", JETONS_VALIDES.access);
    localStorage.setItem("refresh", JETONS_VALIDES.refresh);
    const { saveTokens, queryClient, cleArticle } = await chargerLaPage();
    queryClient.setQueryData(cleArticle(3), { id: 3 });

    saveTokens(JETONS_RENOUVELES);

    expect(queryClient.getQueryData(cleArticle(3))).toEqual({ id: 3 });
  });

  it("relit la page quand une session périmée sans écriture est rouverte par le même membre", async () => {
    const { saveTokens, signalerLaFinDeSession, queryClient, cleArticle } = await chargerLaPage();
    saveTokens(JETONS_VALIDES);
    const lire = vi.fn(async () => ({ id: 3 }));
    const lecteur = new QueryObserver(queryClient, { queryKey: cleArticle(3), queryFn: lire });
    const partir = lecteur.subscribe(() => {});
    await vi.waitFor(() => expect(lecteur.getCurrentResult().data).toEqual({ id: 3 }));

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + DEUX_HEURES);
    signalerLaFinDeSession();
    saveTokens({ access: jetonFactice(), refresh: jetonFactice() });

    expect(lire).toHaveBeenCalledTimes(2);
    expect(lecteur.getCurrentResult().data).toEqual({ id: 3 });
    partir();
  });

  it("refait au retour du membre la première lecture partie sans jeton", async () => {
    const { saveTokens, clearTokens, queryClient, cleArticle } = await chargerLaPage();
    saveTokens(JETONS_VALIDES);
    clearTokens();
    const lire = vi
      .fn(async () => ({ id: 3 }))
      .mockReturnValueOnce(new Promise(() => {}));
    const lecteur = new QueryObserver(queryClient, { queryKey: cleArticle(3), queryFn: lire });
    const partir = lecteur.subscribe(() => {});

    saveTokens(JETONS_RENOUVELES);

    await vi.waitFor(() => expect(lecteur.getCurrentResult().data).toEqual({ id: 3 }));
    partir();
  });

  it("relit au retour du membre son article resté en erreur", async () => {
    const { saveTokens, clearTokens, queryClient, cleArticle } = await chargerLaPage();
    saveTokens(JETONS_VALIDES);
    const lire = vi.fn(async () => ({ id: 3, is_author: true }));
    const lecteur = new QueryObserver(queryClient, { queryKey: cleArticle(3), queryFn: lire });
    const partir = lecteur.subscribe(() => {});
    await vi.waitFor(() => expect(lecteur.getCurrentResult().isSuccess).toBe(true));
    clearTokens();
    lire.mockRejectedValueOnce({ status: 404, data: {} });
    await lecteur.refetch();
    expect(lecteur.getCurrentResult().isError).toBe(true);

    saveTokens(JETONS_RENOUVELES);

    await vi.waitFor(() => expect(lecteur.getCurrentResult().isSuccess).toBe(true));
    partir();
  });
});
