// Un élément désactivé ou retiré laisse le focus retomber sur la page ; qui l'a placé ailleurs depuis le garde.
export function rendreLeFocus(cible: Element | null, options?: FocusOptions) {
  if (cible instanceof HTMLElement && document.activeElement === document.body) {
    cible.focus(options);
  }
}
