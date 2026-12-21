import { vi } from "vitest";

type OptionsEmbla = { watchResize?: (api: unknown) => boolean };

export const ecouteurs = new Map<string, Set<() => void>>();
export const etat = {
  rang: 0,
  enLecture: false,
  playOnInit: false,
  options: undefined as OptionsEmbla | undefined,
};

function emettre(evenement: string) {
  ecouteurs.get(evenement)?.forEach((ecouteur) => ecouteur());
}

// Comme le vrai plugin : un événement part quand l'état change, et seulement alors.
function basculer(enLecture: boolean) {
  if (etat.enLecture === enLecture) return;
  etat.enLecture = enLecture;
  emettre(enLecture ? "autoplay:play" : "autoplay:stop");
}

export const lecteur = {
  play: vi.fn(() => basculer(true)),
  stop: vi.fn(() => basculer(false)),
  isPlaying: () => etat.enLecture,
};

export const api = {
  plugins: () => ({ autoplay: lecteur }),
  on: (evenement: string, ecouteur: () => void) => {
    const attendus = ecouteurs.get(evenement) ?? new Set();
    ecouteurs.set(evenement, attendus.add(ecouteur));
    return api;
  },
  off: (evenement: string, ecouteur: () => void) => {
    ecouteurs.get(evenement)?.delete(ecouteur);
    return api;
  },
  canScrollPrev: () => etat.rang > 0,
  canScrollNext: () => etat.rang < 3,
  selectedScrollSnap: () => etat.rang,
  // Embla n'avance pas au-delà des bords quand `loop` est faux.
  scrollPrev: () => {
    if (etat.rang > 0) etat.rang -= 1;
    emettre("select");
  },
  scrollNext: () => {
    if (etat.rang < 3) etat.rang += 1;
    emettre("select");
  },
};

// Comme Embla : `watchResize`, puis le plugin se détruit et relit `playOnInit`, puis `reInit`.
export function changerDeLargeur() {
  if (etat.options?.watchResize?.(api) === false) {
    throw new Error("Embla ignorerait ce changement de largeur");
  }
  basculer(false);
  basculer(etat.playOnInit);
  emettre("reInit");
}

// Ce que `vi.mock` rend à la place du module : le `vi.mock` reste dans chaque fichier de test.
// jsdom n'a pas `ResizeObserver` : sans ces deux doublures, Embla ne s'initialise pas.
export const module = {
  default: (options: OptionsEmbla) => {
    etat.options = options;
    return [() => {}, api];
  },
};

export const moduleAutoplay = {
  default: vi.fn(({ playOnInit }: { playOnInit: boolean }) => {
    etat.playOnInit = playOnInit;
    etat.enLecture = playOnInit;
    return { name: "autoplay", options: {}, init() {}, destroy() {} };
  }),
};

// À défaire par `vi.unstubAllGlobals()` dans l'`afterEach` du fichier.
export function reduireLesAnimations(reduites: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduites && query === "(prefers-reduced-motion: reduce)",
    })),
  );
}

export function reinitialiserEmbla() {
  moduleAutoplay.default.mockClear();
  lecteur.play.mockClear();
  lecteur.stop.mockClear();
  ecouteurs.clear();
  etat.rang = 0;
}
