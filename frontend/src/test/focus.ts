import { act } from "@testing-library/react";

// Un navigateur retire le focus d'un bouton désactivé. jsdom le lui laisse et y ignore `blur()` :
// le focus passe donc par un élément qu'on retire.
export function perdreLeFocus() {
  const passage = document.createElement("button");
  document.body.append(passage);
  act(() => passage.focus());
  passage.remove();
}
