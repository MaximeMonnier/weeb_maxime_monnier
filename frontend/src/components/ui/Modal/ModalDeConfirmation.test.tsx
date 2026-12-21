import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import ModalDeConfirmation from "./ModalDeConfirmation";
import { perdreLeFocus } from "../../../test/focus";
import { simulerLesDialogues } from "../../../test/modale";

const fenetre = (enCours: boolean) => (
  <ModalDeConfirmation
    open
    title="Supprimer"
    action="Confirmer"
    erreur={null}
    enCours={enCours}
    onConfirmer={() => {}}
    onClose={() => {}}
  >
    Sans retour.
  </ModalDeConfirmation>
);

const bouton = (name: string) => screen.getByRole("button", { name });

beforeEach(simulerLesDialogues);
afterEach(cleanup);

describe("ModalDeConfirmation — fermeture", () => {
  // Le parent referme comme le font les pages : la fermeture passe par `open`, qui ferme le dialogue.
  it("Annuler prévient une seule fois", async () => {
    const fermee = vi.fn();
    function Parent() {
      const [ouverte, setOuverte] = useState(true);
      return (
        <ModalDeConfirmation
          open={ouverte}
          title="Supprimer"
          action="Confirmer"
          erreur={null}
          enCours={false}
          onConfirmer={() => {}}
          onClose={() => {
            fermee();
            setOuverte(false);
          }}
        >
          Sans retour.
        </ModalDeConfirmation>
      );
    }
    render(<Parent />);

    await userEvent.click(bouton("Annuler"));

    expect(fermee).toHaveBeenCalledTimes(1);
  });
});

describe("ModalDeConfirmation — focus après l'attente", () => {
  it("rend le focus au bouton qui a confirmé", () => {
    const { rerender } = render(fenetre(false));
    act(() => bouton("Confirmer").focus());
    rerender(fenetre(true));
    perdreLeFocus();

    rerender(fenetre(false));

    expect(bouton("Confirmer")).toHaveFocus();
  });

  it("ne le donne pas au bouton qui ne l'avait pas", () => {
    const { rerender } = render(fenetre(false));
    rerender(fenetre(true));

    rerender(fenetre(false));

    expect(document.body).toHaveFocus();
  });
});
