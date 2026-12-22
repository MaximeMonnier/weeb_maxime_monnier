import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, waitFor } from "@testing-library/react";

import {
  CHAMPS_INITIAUX,
  monterLeFormulaire,
  refusApi,
  saisir,
} from "../test/formulaire";

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

function remplir(rendu: ReturnType<typeof monterLeFormulaire>) {
  saisir(rendu, "email", "jean@example.com");
  saisir(rendu, "sujet", "Devis");
  saisir(rendu, "message", "Bonjour");
}

describe("useFormulaire - cycle d'envoi", () => {
  it("bloque l'envoi pendant l'appel et le relâche après un succès", async () => {
    let termine = () => {};
    const send = () =>
      new Promise<void>((resolve) => {
        termine = resolve;
      });
    const rendu = monterLeFormulaire();
    remplir(rendu);

    let enCours: Promise<void> = Promise.resolve();
    act(() => {
      enCours = rendu.result.current.envoyer(send)();
    });
    await waitFor(() => expect(rendu.result.current.isSubmitting).toBe(true));

    await act(async () => {
      termine();
      await enCours;
    });
    expect(rendu.result.current.isSubmitting).toBe(false);
  });

  it("relâche l'envoi après un refus", async () => {
    const rendu = monterLeFormulaire();
    remplir(rendu);

    await act(() =>
      rendu.result.current.envoyer(() => Promise.reject({ status: 500, data: {} }))(),
    );

    expect(rendu.result.current.isSubmitting).toBe(false);
  });

  it("signale le départ et la fin de l'envoi, refusé ou non", async () => {
    const surEnvoi = vi.fn();
    const rendu = monterLeFormulaire();
    remplir(rendu);

    await act(() =>
      rendu.result.current.envoyer(() => Promise.reject({ status: 500, data: {} }), { surEnvoi })(),
    );

    expect(surEnvoi.mock.calls).toEqual([[true], [false]]);
  });

  it("ne signale rien quand le schéma refuse la saisie", async () => {
    const surEnvoi = vi.fn();
    const rendu = monterLeFormulaire();

    await act(() => rendu.result.current.envoyer(vi.fn(), { surEnvoi })());

    expect(surEnvoi).not.toHaveBeenCalled();
  });

  it("n'appelle pas l'API quand le schéma refuse la saisie", async () => {
    const send = vi.fn();
    const rendu = monterLeFormulaire();

    await act(() => rendu.result.current.envoyer(send)());

    expect(send).not.toHaveBeenCalled();
    expect(rendu.result.current.errors.email?.message).toBe("L'email est requis");
  });

  it("envoie la saisie courante", async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const rendu = monterLeFormulaire();
    remplir(rendu);

    await act(() => rendu.result.current.envoyer(send)());

    expect(send).toHaveBeenCalledWith({
      email: "jean@example.com",
      sujet: "Devis",
      message: "Bonjour",
      themes: [],
    });
  });
});

describe("useFormulaire - refus de l'API", () => {
  it("range un refus de l'API sous les champs connus, le reste au message d'ensemble", async () => {
    const rendu = monterLeFormulaire({ champs: ["email"] });
    remplir(rendu);

    await act(() =>
      rendu.result.current.envoyer(() =>
        refusApi({
          email: ["Saisissez une adresse email valide."],
          detail: "Requête incomplète.",
        }),
      )(),
    );

    expect(rendu.result.current.errors.email?.message).toBe(
      "Saisissez une adresse email valide.",
    );
    expect(rendu.result.current.formError).toBe("Requête incomplète.");
  });

  it("publie la traduction propre au formulaire, qui reçoit le refus réparti et l'erreur", async () => {
    const erreurApi = { status: 400, data: { email: ["Adresse déjà prise."] } };
    const translate = vi.fn(() => ({
      fieldErrors: {},
      formError: "Impossible de créer ce compte.",
    }));
    const rendu = monterLeFormulaire({ champs: ["email"] });
    remplir(rendu);

    await act(() =>
      rendu.result.current.envoyer(() => Promise.reject(erreurApi), { translate })(),
    );

    expect(translate).toHaveBeenCalledWith(
      { fieldErrors: { email: "Adresse déjà prise." }, formError: null },
      erreurApi,
    );
    expect(rendu.result.current.errors.email).toBeUndefined();
    expect(rendu.result.current.formError).toBe("Impossible de créer ce compte.");
  });

  it("donne au 401 le libellé du formulaire", async () => {
    const rendu = monterLeFormulaire();
    remplir(rendu);

    await act(() =>
      rendu.result.current.envoyer(() => Promise.reject({ status: 401, data: {} }), {
        unauthorized: "Identifiants incorrects.",
      })(),
    );

    expect(rendu.result.current.formError).toBe("Identifiants incorrects.");
  });
});

describe("useFormulaire - succès et confirmation", () => {
  it("vide le formulaire, pose la confirmation et lance apresSucces", async () => {
    const apresSucces = vi.fn();
    const rendu = monterLeFormulaire();
    remplir(rendu);

    await act(() =>
      rendu.result.current.envoyer(async () => "envoyé", {
        succes: (resultat) => `Message ${resultat}.`,
        apresSucces,
      })(),
    );

    expect(rendu.result.current.valeurs).toEqual(CHAMPS_INITIAUX);
    expect(rendu.result.current.confirmation).toBe("Message envoyé.");
    expect(apresSucces).toHaveBeenCalledOnce();
  });

  it("garde la saisie sans texte de succès, et n'appelle apresSucces qu'après un succès", async () => {
    const apresSucces = vi.fn();
    const rendu = monterLeFormulaire();
    remplir(rendu);

    await act(() =>
      rendu.result.current.envoyer(() => Promise.reject({ status: 500, data: {} }), {
        apresSucces,
      })(),
    );
    expect(apresSucces).not.toHaveBeenCalled();
    await act(() => rendu.result.current.envoyer(async () => undefined)());

    expect(rendu.result.current.valeurs.email).toBe("jean@example.com");
    expect(rendu.result.current.confirmation).toBeNull();
  });

  it("efface la confirmation à la frappe, et au nouvel envoi", async () => {
    const rendu = monterLeFormulaire();
    remplir(rendu);
    await act(() =>
      rendu.result.current.envoyer(async () => undefined, { succes: "Message parti." })(),
    );
    expect(rendu.result.current.confirmation).toBe("Message parti.");

    saisir(rendu, "email", "jean@example.org");
    expect(rendu.result.current.confirmation).toBeNull();

    remplir(rendu);
    await act(() =>
      rendu.result.current.envoyer(async () => undefined, { succes: "Message parti." })(),
    );
    // Le succès a vidé le formulaire : le schéma refuse ce nouvel envoi, la confirmation ne reste pas à côté.
    await act(() => rendu.result.current.envoyer(vi.fn())());
    expect(rendu.result.current.confirmation).toBeNull();
  });
});

describe("useFormulaire - focus sans champ refusé", () => {
  it("rend le focus à l'élément qui l'avait, une fois l'envoi relâché", async () => {
    const rendu = monterLeFormulaire();
    remplir(rendu);
    const { email } = rendu.saisies;
    // Un champ désactivé ne prend pas le focus : l'envoi doit déjà être relâché.
    let envoiAuFocus: boolean | undefined;
    email.addEventListener("focus", () => {
      envoiAuFocus = rendu.result.current.isSubmitting;
    });
    email.focus();
    envoiAuFocus = undefined;

    await act(() =>
      rendu.result.current.envoyer(async () => {
        // Un navigateur retire le focus d'un champ désactivé par l'envoi ; jsdom le garde.
        email.blur();
      })(),
    );

    expect(document.activeElement).toBe(email);
    expect(envoiAuFocus).toBe(false);
  });

  it("ne le rend pas à qui l'a déplacé ailleurs", async () => {
    const rendu = monterLeFormulaire();
    remplir(rendu);
    rendu.saisies.email.focus();

    await act(() =>
      rendu.result.current.envoyer(async () => rendu.saisies.sujet.focus())(),
    );

    expect(document.activeElement).toBe(rendu.saisies.sujet);
  });

  it("le rend aussi après un refus qui ne vise aucun champ", async () => {
    const rendu = monterLeFormulaire();
    remplir(rendu);
    rendu.saisies.email.focus();

    await act(() =>
      rendu.result.current.envoyer(async () => {
        rendu.saisies.email.blur();
        throw { status: 500, data: {} };
      })(),
    );

    expect(document.activeElement).toBe(rendu.saisies.email);
  });
});
