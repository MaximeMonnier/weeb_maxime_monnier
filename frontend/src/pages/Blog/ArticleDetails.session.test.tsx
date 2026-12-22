import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import { cleArticle, queryClient } from "../../lib/queryClient";
import { clearTokens, saveTokens, type Jetons } from "../../lib/tokens";
import { ARTICLE, ARTICLE_DE_L_AUTEUR } from "../../test/articles";
import {
  preparerLeDetail,
  rendreLeDetail,
  reponseArticle,
} from "../../test/articleDetails";
import {
  JETONS_RENOUVELES,
  JETONS_VALIDES,
  jetonFactice,
} from "../../test/jetons";
import { appelReseau, reponse, reponseDifferee } from "../../test/reseau";
import { rangerLeCasEtLeStockage } from "../../test/rendu";

const SAISIE = " et la suite en cours";
const TEXTE_SAISI = ARTICLE.content + SAISIE;

beforeEach(() => {
  preparerLeDetail();
  saveTokens(JETONS_VALIDES);
});
afterEach(rangerLeCasEtLeStockage);

// Le cache prévient ses lecteurs au tour suivant : une assertion immédiate lirait l'écran d'avant.
const unTour = () => act(() => new Promise<void>((suite) => setTimeout(suite, 0)));

// Ce que fait un autre onglet : il écrit le stockage, et `storage` n'arrive qu'ici.
async function dansUnAutreOnglet(jetons: Jetons | null) {
  if (jetons === null) {
    localStorage.removeItem("access");
    localStorage.removeItem("refresh");
  } else {
    localStorage.setItem("access", jetons.access);
    localStorage.setItem("refresh", jetons.refresh);
  }
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key: "refresh" }));
  });
  await unTour();
}

const contenu = () =>
  within(screen.getByRole("dialog")).getByLabelText("Contenu de l'article");

async function modifierSansEnregistrer() {
  appelReseau.mockResolvedValue(reponseArticle(ARTICLE_DE_L_AUTEUR));
  rendreLeDetail();
  await userEvent.click(await screen.findByRole("button", { name: "Modifier" }));
  await userEvent.type(contenu(), SAISIE);
}

describe("ArticleDetails : texte en cours quand la session change", () => {
  it("garde la modification en cours quand un autre onglet renouvelle la session", async () => {
    await modifierSansEnregistrer();

    await dansUnAutreOnglet(JETONS_RENOUVELES);

    expect(contenu()).toHaveValue(TEXTE_SAISI);
    expect(appelReseau).toHaveBeenCalledTimes(1);
  });

  it("garde le texte quand le renouvellement est refusé, puis oublie l'article quitté", async () => {
    await modifierSansEnregistrer();
    appelReseau.mockResolvedValue(reponse(401));

    await userEvent.click(
      screen.getByRole("button", { name: "Enregistrer les modifications" }),
    );

    expect(await screen.findByText(/votre session a peut-être expiré/)).toBeInTheDocument();
    expect(contenu()).toHaveValue(TEXTE_SAISI);

    cleanup();

    expect(queryClient.getQueryData(cleArticle(ARTICLE.id))).toBeUndefined();
  });

  it("garde le commentaire en cours quand la session se ferme", async () => {
    rendreLeDetail();
    await userEvent.type(await screen.findByLabelText("Votre commentaire"), "Mon avis");
    // Retenue, une relecture démonterait le champ : rendue aussitôt, elle passerait inaperçue.
    appelReseau.mockReturnValue(new Promise(() => {}));

    await dansUnAutreOnglet(null);

    expect(screen.getByLabelText("Votre commentaire")).toHaveValue("Mon avis");
  });

  it("garde la fenêtre ouverte au retour du même membre, sans relire son article", async () => {
    await modifierSansEnregistrer();
    // Relu, il remonterait le formulaire.
    appelReseau.mockResolvedValue(
      reponseArticle({ ...ARTICLE_DE_L_AUTEUR, updated_at: "2026-09-03T10:00:00Z" }),
    );

    await dansUnAutreOnglet(null);
    await dansUnAutreOnglet(JETONS_RENOUVELES);

    expect(contenu()).toHaveValue(TEXTE_SAISI);
    expect(appelReseau).toHaveBeenCalledTimes(1);
  });

  it("garde la modification en cours quand la relecture d'arrivée rend un article changé", async () => {
    const { promesse, livrer } = reponseDifferee();
    queryClient.setQueryData(cleArticle(ARTICLE.id), ARTICLE_DE_L_AUTEUR);
    appelReseau.mockReturnValue(promesse);
    rendreLeDetail();
    await userEvent.click(await screen.findByRole("button", { name: "Modifier" }));
    await userEvent.type(contenu(), SAISIE);

    livrer(
      reponseArticle({
        ...ARTICLE_DE_L_AUTEUR,
        title: "Titre changé ailleurs",
        updated_at: "2026-09-03T10:00:00Z",
      }),
    );

    expect(await screen.findByText("Titre changé ailleurs")).toBeInTheDocument();
    expect(contenu()).toHaveValue(TEXTE_SAISI);
  });

  it("efface le texte quand un autre membre se connecte", async () => {
    await modifierSansEnregistrer();
    appelReseau.mockResolvedValue(reponseArticle(ARTICLE));
    const autre = jetonFactice({ membre: "2" });

    await dansUnAutreOnglet({ access: autre, refresh: autre });

    expect(await screen.findByText(ARTICLE.title)).toBeInTheDocument();
    expect(screen.queryByDisplayValue(TEXTE_SAISI)).not.toBeInTheDocument();
    expect(appelReseau).toHaveBeenCalledTimes(2);
  });

  it("oublie l'article quitté quand un membre s'est connecté après son ouverture", async () => {
    clearTokens();
    rendreLeDetail();
    await screen.findByText(ARTICLE.title);

    await dansUnAutreOnglet(JETONS_VALIDES);
    await dansUnAutreOnglet(null);
    expect(queryClient.getQueryData(cleArticle(ARTICLE.id))).toBeDefined();
    cleanup();

    expect(queryClient.getQueryData(cleArticle(ARTICLE.id))).toBeUndefined();
  });

  it("n'écrit pas pour un autre membre l'enregistrement répondu après sa connexion", async () => {
    await modifierSansEnregistrer();
    const { promesse, livrer } = reponseDifferee();
    appelReseau.mockReturnValueOnce(promesse).mockResolvedValue(reponseArticle(ARTICLE));
    await userEvent.click(
      screen.getByRole("button", { name: "Enregistrer les modifications" }),
    );
    const autre = jetonFactice({ membre: "2" });
    await dansUnAutreOnglet({ access: autre, refresh: autre });
    await screen.findByText(ARTICLE.title);

    livrer(reponseArticle({ ...ARTICLE_DE_L_AUTEUR, content: TEXTE_SAISI }));
    await unTour();

    expect(queryClient.getQueryData(cleArticle(ARTICLE.id))).toEqual(ARTICLE);
  });
});
