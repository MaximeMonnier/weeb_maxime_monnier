// jsdom n'implémente ni `showModal` ni `close`.
export function simulerLesDialogues() {
  const avantOuverture = new WeakMap<HTMLDialogElement, Element | null>();
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    avantOuverture.set(this, document.activeElement);
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    // Comme le navigateur : le focus revient où il était avant l'ouverture.
    const avant = avantOuverture.get(this);
    if (avant instanceof HTMLElement) avant.focus();
    this.dispatchEvent(new Event("close"));
  };
}
