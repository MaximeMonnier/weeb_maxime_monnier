import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

import Modal from "./Modal";
import { simulerLesDialogues } from "../../../test/modale";

beforeEach(simulerLesDialogues);

afterEach(cleanup);

function afficherLaFenetre(
  onClose: () => void,
  onCancel?: React.ReactEventHandler<HTMLDialogElement>,
) {
  render(
    <Modal open title="Fenêtre de test" onClose={onClose} onCancel={onCancel}>
      <p>Contenu</p>
    </Modal>,
  );
  return document.querySelector("dialog");
}

const croix = () => screen.getByText("✕");

describe("Modal — croix", () => {
  it("la croix ferme la fenêtre et ne prévient le parent qu'une fois", async () => {
    const onClose = vi.fn();
    const fenetre = afficherLaFenetre(onClose);
    expect(fenetre).toHaveAttribute("open");

    await userEvent.click(croix());

    expect(fenetre).not.toHaveAttribute("open");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("la croix respecte un parent qui refuse la fermeture", async () => {
    const onClose = vi.fn();
    const onCancel = vi.fn((e: React.SyntheticEvent) => e.preventDefault());
    const fenetre = afficherLaFenetre(onClose, onCancel);

    await userEvent.click(croix());

    expect(onCancel).toHaveBeenCalledOnce();
    expect(fenetre).toHaveAttribute("open");
    expect(onClose).not.toHaveBeenCalled();
  });
});
