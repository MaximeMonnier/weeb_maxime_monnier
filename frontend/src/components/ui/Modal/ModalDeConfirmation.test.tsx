import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import ModalDeConfirmation from "./ModalDeConfirmation";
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

// jsdom garde le focus d'un élément désactivé, un navigateur le retire.
const perdreLeFocus = () => act(() => (document.activeElement as HTMLElement).blur());

beforeEach(simulerLesDialogues);
afterEach(cleanup);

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
