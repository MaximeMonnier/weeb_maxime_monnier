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
});
