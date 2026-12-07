import { useEffect, useRef, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";

export function useCarrousel() {
  const [animationsReduites] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  // `stopOnInteraction: false` relancerait le défilement à la sortie du survol, pause demandée comprise.
  const [autoplay] = useState(() =>
    Autoplay({
      delay: 3500,
      stopOnInteraction: true,
      stopOnMouseEnter: true,
      playOnInit: !animationsReduites,
    }),
  );
  // `enPause` ne s'écrit que par les événements du plugin : le survol, le focus ou un geste l'arrêtent aussi.
  const [enPause, setEnPause] = useState(animationsReduites);
  const [courant, setCourant] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  // Au changement de largeur, le plugin relit `playOnInit` : l'état d'avant, noté ici, est rejoué sur `reInit`.
  const enLecture = useRef(!animationsReduites);

  const [emblaRef, emblaApi] = useEmblaCarousel(
    {
      loop: false,
      watchResize: (api) => {
        enLecture.current = api.plugins().autoplay.isPlaying();
        return true;
      },
    },
    [autoplay],
  );

  // Le plugin n'écoute que le focus d'une slide, or elles ne portent que des images.
  const arreter = () => emblaApi?.plugins().autoplay?.stop();
  // Arrêt au clic aussi : Safari ne donne pas le focus à un bouton touché.
  const goToPrev = () => {
    arreter();
    emblaApi?.scrollPrev();
  };
  const goToNext = () => {
    arreter();
    emblaApi?.scrollNext();
  };

  const basculerPause = () => {
    const lecteur = emblaApi?.plugins().autoplay;
    if (enPause) lecteur?.play();
    else lecteur?.stop();
  };

  useEffect(() => {
    if (!emblaApi) return;

    const updateButtons = () => {
      setCourant(emblaApi.selectedScrollSnap());
      setCanPrev(emblaApi.canScrollPrev());
      setCanNext(emblaApi.canScrollNext());
    };
    const signalerPause = () => setEnPause(true);
    const signalerLecture = () => setEnPause(false);
    const rejouerLEtat = () => {
      const lecteur = emblaApi.plugins().autoplay;
      if (enLecture.current) lecteur?.play();
      else lecteur?.stop();
    };

    updateButtons();

    emblaApi.on("select", updateButtons);
    emblaApi.on("reInit", updateButtons);
    emblaApi.on("reInit", rejouerLEtat);
    emblaApi.on("autoplay:stop", signalerPause);
    emblaApi.on("autoplay:play", signalerLecture);

    return () => {
      emblaApi.off("select", updateButtons);
      emblaApi.off("reInit", updateButtons);
      emblaApi.off("reInit", rejouerLEtat);
      emblaApi.off("autoplay:stop", signalerPause);
      emblaApi.off("autoplay:play", signalerLecture);
    };
  }, [emblaApi]);

  return {
    emblaRef,
    courant,
    enPause,
    canPrev,
    canNext,
    goToPrev,
    goToNext,
    basculerPause,
    arreter,
  };
}
