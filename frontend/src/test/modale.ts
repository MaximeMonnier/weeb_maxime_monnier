import { vi } from "vitest";

export const ouvrirFenetre = vi.fn(function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
});

// jsdom n'implémente ni `showModal` ni `close`.
export function simulerLesDialogues() {
  ouvrirFenetre.mockClear();
  HTMLDialogElement.prototype.showModal = ouvrirFenetre;
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}
