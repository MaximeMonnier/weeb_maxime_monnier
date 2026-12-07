// Lu grâce au `css: true` de `vite.config.ts` : sans lui, une chaîne vide.
import sourceDuCss from "../index.css?raw";

export { sourceDuCss };

export function blocDe(selecteur: string): string {
  const debut = sourceDuCss.indexOf(`${selecteur} {`);
  if (debut === -1) throw new Error(`bloc ${selecteur} introuvable`);
  return sourceDuCss.slice(debut, sourceDuCss.indexOf("}", debut));
}

export function couleursDe(bloc: string): string[] {
  return [...bloc.matchAll(/--(color-[\w-]+):/g)].map(([, nom]) => nom);
}
