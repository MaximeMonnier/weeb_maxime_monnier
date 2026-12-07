import { ChevronLeft, ChevronRight } from "lucide-react";
import BoutonPause from "../../ui/Button/BoutonPause";
import { buttonClasses } from "../../ui/Button/buttonClasses";
import { useCarrousel } from "../../../hooks/useCarrousel";
import { IMAGES_VITRINE } from "../Vitrine/images";

const BOUTON_FLECHE = buttonClasses({
  variant: "outline",
  size: "icon",
  rond: true,
});

const CADRE_SLIDE = "aspect-[1100/661] w-full rounded-lg object-cover";
// `carres` est carrée : rognée par le cadre, elle perdrait ses bords.
const CADRE_SLIDE_CARRE =
  "aspect-[1100/661] w-full rounded-lg object-contain bg-surface-alt";

const SLIDES = [
  { image: IMAGES_VITRINE.equipe, cadre: CADRE_SLIDE },
  { image: IMAGES_VITRINE.carres, cadre: CADRE_SLIDE_CARRE },
  { image: IMAGES_VITRINE.code, cadre: CADRE_SLIDE },
  { image: IMAGES_VITRINE.vagues, cadre: CADRE_SLIDE },
];

const Slider = () => {
  const {
    emblaRef,
    enPause,
    canPrev,
    canNext,
    goToPrev,
    goToNext,
    basculerPause,
    arreterAuFocus,
  } = useCarrousel();

  return (
    <div className="w-full max-w-[1100px]">
      <div className="embla__viewport" ref={emblaRef}>
        <div className="embla__container">
          {SLIDES.map(({ image, cadre }) => (
            <div key={image.src} className="embla__slide">
              <img src={image.src} alt={image.alt} className={cadre} />
            </div>
          ))}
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

        <BoutonPause enPause={enPause} onClick={basculerPause} />
      </div>
    </div>
  );
};

export default Slider;
