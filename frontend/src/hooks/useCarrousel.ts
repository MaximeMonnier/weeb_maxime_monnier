import { useEffect, useState } from "react";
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
  const [enPause, setEnPause] = useState(animationsReduites);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: false }, [autoplay]);

  const goToPrev = () => emblaApi?.scrollPrev();
  const goToNext = () => emblaApi?.scrollNext();

  const basculerPause = () => {
    const lecteur = emblaApi?.plugins().autoplay;
    if (enPause) lecteur?.play();
    else lecteur?.stop();
    setEnPause(!enPause);
  };
  // Le plugin n'écoute que le focus d'une slide, or elles ne portent que des images.
  const arreterAuFocus = () => emblaApi?.plugins().autoplay?.stop();

  useEffect(() => {
    if (!emblaApi) return;

    const updateButtons = () => {
      setCanPrev(emblaApi.canScrollPrev());
      setCanNext(emblaApi.canScrollNext());
    };
    // Le survol, le focus d'une flèche ou un geste arrêtent aussi le défilement : le libellé suit.
    const signalerPause = () => setEnPause(true);
    const signalerLecture = () => setEnPause(false);

    updateButtons();

    emblaApi.on("select", updateButtons);
    emblaApi.on("reInit", updateButtons);
    emblaApi.on("autoplay:stop", signalerPause);
    emblaApi.on("autoplay:play", signalerLecture);

    return () => {
      emblaApi.off("select", updateButtons);
      emblaApi.off("reInit", updateButtons);
      emblaApi.off("autoplay:stop", signalerPause);
      emblaApi.off("autoplay:play", signalerLecture);
    };
  }, [emblaApi]);

  return {
    emblaRef,
    enPause,
    canPrev,
    canNext,
    goToPrev,
    goToNext,
    basculerPause,
    arreterAuFocus,
  };
}
