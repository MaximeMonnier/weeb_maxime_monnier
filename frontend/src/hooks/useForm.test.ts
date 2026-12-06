import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ChangeEvent, FormEvent } from "react";
import { flushSync } from "react-dom";

import { useForm } from "./useForm";

const CHAMPS_INITIAUX = { email: "", sujet: "", message: "" };

// Le hook ne lit que `name` et `value` de la cible, d'où la conversion.
function frappe(balise: "input" | "textarea", name: string, value: string) {
  const cible = document.createElement(balise);
  cible.name = name;
  cible.value = value;
  return { target: cible } as ChangeEvent<
    HTMLInputElement | HTMLTextAreaElement
  >;
}

function envoi() {
  return { preventDefault: vi.fn() } as unknown as FormEvent;
}

afterEach(cleanup);

describe("useForm — écriture des champs", () => {
  it("écrit le champ que l'événement nomme, et lui seul", () => {
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));

    act(() => result.current.handleChange(frappe("input", "sujet", "Devis")));

    expect(result.current.formData).toEqual({
      email: "",
      sujet: "Devis",
      message: "",
    });
  });

  it("traite une zone de texte comme un champ de saisie", () => {
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));

    act(() =>
      result.current.handleChange(frappe("textarea", "message", "Bonjour")),
    );

    expect(result.current.formData.message).toBe("Bonjour");
  });
});

describe("useForm — péremption des erreurs à la frappe", () => {
  it("efface l'erreur du champ retouché, et garde celle des autres", async () => {
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));

    await act(() =>
      result.current.submit(envoi(), {
        rules: () => ({
          email: "L'email est requis",
          message: "Le message est requis",
        }),
        fields: [],
        send: vi.fn(),
      }),
    );
    act(() =>
      result.current.handleChange(frappe("input", "email", "jean@example.com")),
    );

    expect(result.current.errors.email).toBeUndefined();
    expect(result.current.errors.message).toBe("Le message est requis");
  });

  it("périme le message d'ensemble, qui portait sur l'envoi précédent", async () => {
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));

    await act(() =>
      result.current.submit(envoi(), {
        fields: [],
        send: () => Promise.reject({ status: 500, data: {} }),
      }),
    );
    expect(result.current.formError).not.toBeNull();
    act(() => result.current.handleChange(frappe("input", "email", "j")));

    expect(result.current.formError).toBeNull();
  });
});

describe("useForm — application des règles", () => {
  it("publie les erreurs trouvées et n'appelle pas l'API", async () => {
    const send = vi.fn();
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));

    await act(() =>
      result.current.submit(envoi(), {
        rules: (values) => (values.email ? {} : { email: "L'email est requis" }),
        fields: [],
        send,
      }),
    );

    expect(send).not.toHaveBeenCalled();
    expect(result.current.errors.email).toBe("L'email est requis");
  });

  it("applique les règles à la saisie courante, pas aux valeurs initiales", async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));

    act(() =>
      result.current.handleChange(frappe("input", "email", "jean@example.com")),
    );
    await act(() =>
      result.current.submit(envoi(), {
        rules: (values) => (values.email ? {} : { email: "L'email est requis" }),
        fields: [],
        send,
      }),
    );

    expect(send).toHaveBeenCalledWith({
      email: "jean@example.com",
      sujet: "",
      message: "",
    });
    expect(result.current.errors).toEqual({});
  });
});

function formulaireMonte() {
  const formulaire = document.createElement("form");
  for (const name of ["email", "sujet", "message"]) {
    const champ = document.createElement("input");
    champ.name = name;
    formulaire.append(champ);
  }
  document.body.append(formulaire);
  return formulaire;
}

describe("useForm — focus sur le refus", () => {
  it("donne le focus au premier champ refusé par l'API, une fois son erreur publiée", async () => {
    const formulaire = formulaireMonte();
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));
    const sujet = formulaire.elements.namedItem("sujet") as HTMLInputElement;
    let erreurAuFocus: string | undefined;
    sujet.addEventListener("focus", () => {
      erreurAuFocus = result.current.errors.sujet;
    });
    const evenement = { preventDefault: vi.fn(), currentTarget: formulaire } as unknown as FormEvent;

    try {
      await act(async () => {
        const envoye = result.current.submit(evenement, {
          fields: ["message", "sujet"],
          send: () =>
            Promise.reject({
              status: 400,
              data: { message: ["Message refusé."], sujet: ["Sujet refusé."] },
            }),
        });
        // Comme React, qui remet currentTarget à null dès le gestionnaire rendu.
        Object.assign(evenement, { currentTarget: null });
        await envoye;
      });

      expect(document.activeElement).toBe(sujet);
      expect(erreurAuFocus).toBe("Sujet refusé.");
    } finally {
      formulaire.remove();
    }
  });

  it("rouvre la saisie avant de donner le focus", async () => {
    const formulaire = formulaireMonte();
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));
    const sujet = formulaire.elements.namedItem("sujet") as HTMLInputElement;
    // Un champ désactivé ne prend pas le focus : l'envoi doit déjà être relâché.
    let envoiAuFocus: boolean | undefined;
    sujet.addEventListener("focus", () => {
      envoiAuFocus = result.current.isSubmitting;
    });
    const evenement = { preventDefault: vi.fn(), currentTarget: formulaire } as unknown as FormEvent;

    try {
      await act(() =>
        result.current.submit(evenement, {
          fields: ["sujet"],
          send: () => Promise.reject({ status: 400, data: { sujet: ["Sujet refusé."] } }),
        }),
      );

      expect(envoiAuFocus).toBe(false);
    } finally {
      formulaire.remove();
    }
  });

  it("donne le focus au premier champ refusé par les règles, dans l'ordre du formulaire", async () => {
    const formulaire = formulaireMonte();
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));
    const sujet = formulaire.elements.namedItem("sujet") as HTMLInputElement;
    // L'erreur doit déjà être publiée quand le champ prend le focus, sinon le refus n'est pas lu.
    let erreurAuFocus: string | undefined;
    sujet.addEventListener("focus", () => {
      erreurAuFocus = result.current.errors.sujet;
    });

    try {
      await act(() =>
        result.current.submit(
          { preventDefault: vi.fn(), currentTarget: formulaire } as unknown as FormEvent,
          {
            rules: () => ({ message: "Le message est requis", sujet: "Le sujet est requis" }),
            fields: [],
            send: vi.fn(),
          },
        ),
      );

      expect(document.activeElement).toBe(sujet);
      expect(erreurAuFocus).toBe("Le sujet est requis");
    } finally {
      formulaire.remove();
    }
  });
});

describe("useForm — focus sans champ refusé", () => {
  // jsdom garde le focus d'un élément désactivé, un navigateur le retire : d'où `blur()`.
  async function envoyerDepuis(
    formulaire: HTMLFormElement,
    send: () => Promise<void>,
  ) {
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));
    const evenement = { preventDefault: vi.fn(), currentTarget: formulaire } as unknown as FormEvent;
    await act(() => result.current.submit(evenement, { fields: [], send }));
  }

  it("rend le focus à l'élément qui l'avait, une fois l'envoi relâché", async () => {
    const formulaire = formulaireMonte();
    const email = formulaire.elements.namedItem("email") as HTMLInputElement;
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));
    // Un champ désactivé ne prend pas le focus : l'envoi doit déjà être relâché.
    let envoiAuFocus: boolean | undefined;
    email.addEventListener("focus", () => {
      envoiAuFocus = result.current.isSubmitting;
    });
    email.focus();
    const evenement = { preventDefault: vi.fn(), currentTarget: formulaire } as unknown as FormEvent;
    envoiAuFocus = undefined;

    try {
      await act(() =>
        result.current.submit(evenement, {
          fields: [],
          send: async () => {
            // Dans `act`, le rendu « envoi en cours » attendrait la fin ; un navigateur l'a déjà fait.
            flushSync(() => result.current.clearErrors());
            email.blur();
          },
        }),
      );

      expect(document.activeElement).toBe(email);
      expect(envoiAuFocus).toBe(false);
    } finally {
      formulaire.remove();
    }
  });

  it("ne le rend pas à qui l'a déplacé ailleurs", async () => {
    const formulaire = formulaireMonte();
    const email = formulaire.elements.namedItem("email") as HTMLInputElement;
    const sujet = formulaire.elements.namedItem("sujet") as HTMLInputElement;
    email.focus();

    try {
      await envoyerDepuis(formulaire, async () => sujet.focus());

      expect(document.activeElement).toBe(sujet);
    } finally {
      formulaire.remove();
    }
  });

  it("le rend aussi après un refus qui ne vise aucun champ", async () => {
    const formulaire = formulaireMonte();
    const email = formulaire.elements.namedItem("email") as HTMLInputElement;
    email.focus();

    try {
      await envoyerDepuis(formulaire, async () => {
        email.blur();
        throw { status: 500, data: {} };
      });

      expect(document.activeElement).toBe(email);
    } finally {
      formulaire.remove();
    }
  });
});

describe("useForm — cycle d'envoi", () => {
  it("bloque l'envoi pendant l'appel et le relâche après un succès", async () => {
    let termine = () => {};
    const send = () =>
      new Promise<void>((resolve) => {
        termine = resolve;
      });
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));

    let enCours: Promise<void> = Promise.resolve();
    act(() => {
      enCours = result.current.submit(envoi(), { fields: [], send });
    });
    expect(result.current.isSubmitting).toBe(true);

    await act(async () => {
      termine();
      await enCours;
    });
    expect(result.current.isSubmitting).toBe(false);
  });

  it("relâche l'envoi après un refus", async () => {
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));

    await act(() =>
      result.current.submit(envoi(), {
        fields: [],
        send: () => Promise.reject({ status: 500, data: {} }),
      }),
    );

    expect(result.current.isSubmitting).toBe(false);
  });

  it("range un refus de l'API sous les champs connus, le reste au message d'ensemble", async () => {
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));

    await act(() =>
      result.current.submit(envoi(), {
        fields: ["email"],
        send: () =>
          Promise.reject({
            status: 400,
            data: {
              email: ["Saisissez une adresse email valide."],
              detail: "Requête incomplète.",
            },
          }),
      }),
    );

    expect(result.current.errors).toEqual({
      email: "Saisissez une adresse email valide.",
    });
    expect(result.current.formError).toBe("Requête incomplète.");
  });

  it("publie la traduction propre au formulaire, qui reçoit le refus réparti et l'erreur", async () => {
    const refusApi = { status: 400, data: { email: ["Adresse déjà prise."] } };
    const translate = vi.fn(() => ({
      fieldErrors: {},
      formError: "Impossible de créer ce compte.",
    }));
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));

    await act(() =>
      result.current.submit(envoi(), {
        fields: ["email"],
        send: () => Promise.reject(refusApi),
        translate,
      }),
    );

    expect(translate).toHaveBeenCalledWith(
      { fieldErrors: { email: "Adresse déjà prise." }, formError: null },
      refusApi,
    );
    expect(result.current.errors).toEqual({});
    expect(result.current.formError).toBe("Impossible de créer ce compte.");
  });
});

describe("useForm — confirmation", () => {
  // Les règles refusent ici l'envoi : la confirmation ne doit pas rester à côté du refus.
  it("efface la confirmation au nouvel envoi", async () => {
    const { result } = renderHook(() => useForm(CHAMPS_INITIAUX));

    act(() => result.current.setConfirmation("Message parti."));
    await act(() =>
      result.current.submit(envoi(), {
        rules: () => ({ email: "L'email est requis" }),
        fields: [],
        send: vi.fn(),
      }),
    );

    expect(result.current.confirmation).toBeNull();
  });
});

describe("useForm — champ sans valeur dans l'état", () => {
  it("range sous ce champ la règle et le refus de l'API qui le visent", async () => {
    const { result } = renderHook(() =>
      useForm<typeof CHAMPS_INITIAUX, "piece">(CHAMPS_INITIAUX),
    );

    await act(() =>
      result.current.submit(envoi(), {
        rules: () => ({ piece: "Fichier trop lourd." }),
        fields: [],
        send: vi.fn(),
      }),
    );
    expect(result.current.errors).toEqual({ piece: "Fichier trop lourd." });

    await act(() =>
      result.current.submit(envoi(), {
        fields: ["piece"],
        send: () =>
          Promise.reject({ status: 400, data: { piece: ["Format refusé."] } }),
      }),
    );
    expect(result.current.errors).toEqual({ piece: "Format refusé." });
    expect(result.current.formError).toBeNull();
  });

  it("périme son erreur et le message d'ensemble quand il change, sans toucher aux autres", async () => {
    const { result } = renderHook(() =>
      useForm<typeof CHAMPS_INITIAUX, "piece">(CHAMPS_INITIAUX),
    );

    await act(() =>
      result.current.submit(envoi(), {
        fields: ["piece", "email"],
        send: () =>
          Promise.reject({
            status: 400,
            data: {
              piece: ["Format refusé."],
              email: ["Adresse invalide."],
              detail: "Requête incomplète.",
            },
          }),
      }),
    );
    act(() => result.current.markChanged("piece"));

    expect(result.current.errors.piece).toBeUndefined();
    expect(result.current.errors.email).toBe("Adresse invalide.");
    expect(result.current.formError).toBeNull();
  });
});
