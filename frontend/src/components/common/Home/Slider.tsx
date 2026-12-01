import { useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonClasses } from "../../ui/Button/buttonClasses";
import { IMAGES_VITRINE } from "./images";

const BOUTON_FLECHE = buttonClasses({
  variant: "outline",
  size: "icon",
  rond: true,
});

const CADRE_SLIDE = "aspect-[1100/661] w-full rounded-lg object-cover";
// img2 est carrée : rognée par le cadre, elle perdrait ses bords.
const CADRE_SLIDE_CARRE =
  "aspect-[1100/661] w-full rounded-lg object-contain bg-surface-alt";

const Slider = () => {
  const [animationsReduites] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  // `stopOnInteraction: false` relancerait le défilement à la sortie du survol, pause demandée comprise.
  const [autoplay] = useState(() =>
    Autoplay({
      delay: 3500,
      stopOnInteraction: true,
      stopOnMouseEnter: true,
      stopOnFocusIn: true,
      playOnInit: !animationsReduites,
    }),
  );
  const [enPause, setEnPause] = useState(animationsReduites);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: false }, [
    autoplay,
  ]);

  const goToPrev = () => emblaApi?.scrollPrev();
  const goToNext = () => emblaApi?.scrollNext();

  // WCAG 2.2.2 : un défilement automatique se met en pause.
  const basculerPause = () => {
    const lecteur = emblaApi?.plugins().autoplay;
    if (enPause) lecteur?.play();
    else lecteur?.stop();
    setEnPause(!enPause);
  };
  // `stopOnFocusIn` ne voit que le focus d'une slide, or elles ne portent que des images.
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

  return (
    <div className="w-full max-w-[1100px]">
      <div className="embla__viewport" ref={emblaRef}>
        <div className="embla__container">
          <div className="embla__slide">
            <img
              src={IMAGES_VITRINE.equipe.src}
              alt={IMAGES_VITRINE.equipe.alt}
              className={CADRE_SLIDE}
            />
          </div>
          <div className="embla__slide">
            <img
              src={IMAGES_VITRINE.carres.src}
              alt={IMAGES_VITRINE.carres.alt}
              className={CADRE_SLIDE_CARRE}
            />
          </div>
          <div className="embla__slide">
            <img
              src={IMAGES_VITRINE.code.src}
              alt={IMAGES_VITRINE.code.alt}
              className={CADRE_SLIDE}
            />
          </div>
          <div className="embla__slide">
            <img
              src={IMAGES_VITRINE.vagues.src}
              alt={IMAGES_VITRINE.vagues.alt}
              className={CADRE_SLIDE}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={goToPrev}
          onFocus={arreterAuFocus}
          disabled={!canPrev}
          aria-label="Slide précédente"
          className={BOUTON_FLECHE}
        >
          <ChevronLeft size={20} strokeWidth={2.2} />
        </button>

        <button
          type="button"
          onClick={goToNext}
          onFocus={arreterAuFocus}
          disabled={!canNext}
          aria-label="Slide suivante"
          className={BOUTON_FLECHE}
        >
          <ChevronRight size={20} strokeWidth={2.2} />
        </button>

        <button
          type="button"
          onClick={basculerPause}
          className={buttonClasses({ variant: "ghost", size: "sm" })}
        >
          {enPause ? "Reprendre le défilement" : "Mettre en pause"}
        </button>
      </div>
    </div>
  );
};

export default Slider;
