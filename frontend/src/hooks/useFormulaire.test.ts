import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, waitFor } from "@testing-library/react";

import {
  monterLeFormulaire,
  refusApi,
  saisir,
} from "./useFormulaire.support";

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

describe("useFormulaire - focus sur le refus", () => {
  it("déplace le focus après le rendu de l'erreur", async () => {
    const rendu = monterLeFormulaire({ champs: ["message", "sujet"] });
    let erreurAuFocus: string | undefined;
    rendu.saisies.sujet.addEventListener("focus", () => {
      erreurAuFocus = rendu.result.current.errors.sujet?.message;
    });
    saisir(rendu, "email", "jean@example.com");
    saisir(rendu, "sujet", "Devis");
    saisir(rendu, "message", "Bonjour");

    await act(() =>
      rendu.result.current.envoyer(() =>
        refusApi({ message: ["Message refusé."], sujet: ["Sujet refusé."] }),
      )(),
    );

    // `setFocus` de React Hook Form pose le focus dans un `setTimeout`.
    await waitFor(() => expect(document.activeElement).toBe(rendu.saisies.sujet));
    expect(erreurAuFocus).toBe("Sujet refusé.");
  });

  it("déplace le focus après le rendu de l'erreur du schéma, sur le premier champ dans l'ordre du formulaire", async () => {
    const rendu = monterLeFormulaire();
    let erreurAuFocus: string | undefined;
    rendu.saisies.sujet.addEventListener("focus", () => {
      erreurAuFocus = rendu.result.current.errors.sujet?.message;
    });
    saisir(rendu, "email", "jean@example.com");
    const send = vi.fn();

    await act(() => rendu.result.current.envoyer(send)());

    expect(send).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(rendu.saisies.sujet));
    expect(erreurAuFocus).toBe("Le sujet est requis");
  });

  it("attend que le champ soit rouvert avant de lui donner le focus", async () => {
    const rendu = monterLeFormulaire({ champs: ["sujet"] });
    saisir(rendu, "email", "jean@example.com");
    saisir(rendu, "sujet", "Devis");
    saisir(rendu, "message", "Bonjour");
    // Un champ désactivé ne prend pas le focus : l'envoi doit déjà être relâché.
    let champDesactiveAuFocus: boolean | undefined;
    rendu.saisies.sujet.addEventListener("focus", () => {
      champDesactiveAuFocus = rendu.saisies.sujet.matches(":disabled");
    });

    await act(() =>
      rendu.result.current.envoyer(async () => {
        rendu.fieldset.disabled = true;
        return refusApi({ sujet: ["Sujet refusé."] });
      })(),
    );

    await waitFor(() => expect(document.activeElement).toBe(rendu.saisies.sujet));
    expect(champDesactiveAuFocus).toBe(false);
  });
});

describe("useFormulaire - péremption des erreurs à la frappe", () => {
  it("efface l'erreur du champ retouché, et garde celle des autres", async () => {
    const rendu = monterLeFormulaire();

    await act(() => rendu.result.current.envoyer(vi.fn())());
    saisir(rendu, "email", "jean@example.com");

    expect(rendu.result.current.errors.email).toBeUndefined();
    expect(rendu.result.current.errors.sujet?.message).toBe("Le sujet est requis");
    expect(rendu.result.current.errors.message?.message).toBe("Le message est requis");
  });

  it("efface le message d'ensemble à la première frappe", async () => {
    const rendu = monterLeFormulaire();
    saisir(rendu, "email", "jean@example.com");
    saisir(rendu, "sujet", "Devis");
    saisir(rendu, "message", "Bonjour");

    await act(() =>
      rendu.result.current.envoyer(() => Promise.reject({ status: 500, data: {} }))(),
    );
    expect(rendu.result.current.formError).not.toBeNull();
    saisir(rendu, "email", "jean@example.org");

    expect(rendu.result.current.formError).toBeNull();
  });

  it("ne revalide pas à la frappe : une valeur encore vide ne réécrit aucune erreur", async () => {
    const rendu = monterLeFormulaire();

    await act(() => rendu.result.current.envoyer(vi.fn())());
    saisir(rendu, "sujet", "");

    expect(rendu.result.current.errors.sujet).toBeUndefined();
  });

  it("efface l'erreur d'un champ écrit par setValue, comme une frappe", async () => {
    const rendu = monterLeFormulaire();

    await act(() => rendu.result.current.envoyer(vi.fn())());
    act(() => rendu.result.current.setValue("message", "Bonjour"));

    expect(rendu.result.current.errors.message).toBeUndefined();
    expect(rendu.result.current.valeurs.message).toBe("Bonjour");
  });
});
