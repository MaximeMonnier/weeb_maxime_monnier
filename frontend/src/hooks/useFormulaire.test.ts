import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, waitFor } from "@testing-library/react";

import {
  monterLeFormulaire,
  refusApi,
  saisir,
} from "../test/formulaire";

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

describe("useFormulaire - branchement d'un champ", () => {
  it("champ rend l'enregistrement et le message du refus", async () => {
    const rendu = monterLeFormulaire();
    saisir(rendu, "email", "jean@example.com");

    await act(() => rendu.result.current.envoyer(vi.fn())());

    expect(rendu.result.current.champ("sujet")).toEqual({
      name: "sujet",
      onChange: expect.any(Function),
      onBlur: expect.any(Function),
      ref: expect.any(Function),
      error: "Le sujet est requis",
    });
    expect(rendu.result.current.champ("email").error).toBeUndefined();
  });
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

  it("donne le focus au premier champ refusé dans l'ordre du DOM, pas dans celui des valeurs initiales", async () => {
    const rendu = monterLeFormulaire({ ordreDom: ["message", "sujet", "email"] });

    await act(() => rendu.result.current.envoyer(vi.fn())());

    await waitFor(() => expect(document.activeElement).toBe(rendu.saisies.message));
  });

  it("donne le focus à un groupe de cases refusé, à son rang dans la page", async () => {
    const rendu = monterLeFormulaire();
    saisir(rendu, "email", "jean@example.com");
    saisir(rendu, "sujet", "Devis");
    saisir(rendu, "message", "Bonjour");

    await act(() =>
      rendu.result.current.envoyer(() =>
        refusApi({ themes: ["Thème refusé."], message: ["Message refusé."] }),
      )(),
    );

    await waitFor(() => expect(document.activeElement).toBe(rendu.cases[0]));
  });

  it("rend le focus à l'élément qui l'avait quand aucun champ refusé ne peut le prendre", async () => {
    const rendu = monterLeFormulaire({ champs: ["email"], sansRef: ["email"] });
    act(() => rendu.result.current.setValue("email", "jean@example.com"));
    saisir(rendu, "sujet", "Devis");
    saisir(rendu, "message", "Bonjour");
    rendu.saisies.sujet.focus();

    await act(() =>
      rendu.result.current.envoyer(async () => {
        rendu.saisies.sujet.blur();
        return refusApi({ email: ["Email refusé."] });
      })(),
    );

    expect(rendu.result.current.errors.email?.message).toBe("Email refusé.");
    expect(document.activeElement).toBe(rendu.saisies.sujet);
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
