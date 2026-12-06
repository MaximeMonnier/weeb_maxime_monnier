import sourceDuHtml from "../../index.html?raw";

// Lu ici seulement : le hash de la politique, le thème et les classes posées en dépendent.
export const SCRIPTS_EN_LIGNE = [
  ...sourceDuHtml.matchAll(/<script>([\s\S]*?)<\/script>/g),
].map(([, code]) => code);
