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
  // Le plugin se détruit puis relit `playOnInit` à chaque `reInit` (changement de largeur) : le choix du bouton doit être rejoué.
  const choix = useRef<"pause" | "lecture" | null>(null);

  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: false }, [autoplay]);

  const goToPrev = () => emblaApi?.scrollPrev();
  const goToNext = () => emblaApi?.scrollNext();

  const basculerPause = () => {
    const lecteur = emblaApi?.plugins().autoplay;
    choix.current = enPause ? "lecture" : "pause";
    if (enPause) lecteur?.play();
    else lecteur?.stop();
  };
  // Le plugin n'écoute que le focus d'une slide, or elles ne portent que des images.
  const arreterAuFocus = () => emblaApi?.plugins().autoplay?.stop();

  useEffect(() => {
    if (!emblaApi) return;

    const updateButtons = () => {
      setCourant(emblaApi.selectedScrollSnap());
      setCanPrev(emblaApi.canScrollPrev());
      setCanNext(emblaApi.canScrollNext());
    };
    const signalerPause = () => setEnPause(true);
    const signalerLecture = () => setEnPause(false);
    const rejouerLeChoix = () => {
      const lecteur = emblaApi.plugins().autoplay;
      if (choix.current === "pause") lecteur?.stop();
      else if (choix.current === "lecture") lecteur?.play();
    };

    updateButtons();

    emblaApi.on("select", updateButtons);
    emblaApi.on("reInit", updateButtons);
    emblaApi.on("reInit", rejouerLeChoix);
    emblaApi.on("autoplay:stop", signalerPause);
    emblaApi.on("autoplay:play", signalerLecture);

    return () => {
      emblaApi.off("select", updateButtons);
      emblaApi.off("reInit", updateButtons);
      emblaApi.off("reInit", rejouerLeChoix);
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
    arreterAuFocus,
  };
}
