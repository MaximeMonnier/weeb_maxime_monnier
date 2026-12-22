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

// Le cadre prend les proportions de la première image.
const RAPPORT_DU_CADRE = {
  aspectRatio: `${IMAGES_VITRINE.equipe.largeur} / ${IMAGES_VITRINE.equipe.hauteur}`,
};
const CADRE_SLIDE = "w-full rounded-lg object-cover";
// `carres` est carrée : rognée par le cadre, elle perdrait ses bords.
const CADRE_SLIDE_CARRE = "w-full rounded-lg object-contain bg-surface-alt";

const SLIDES = [
  { image: IMAGES_VITRINE.equipe, cadre: CADRE_SLIDE },
  { image: IMAGES_VITRINE.carres, cadre: CADRE_SLIDE_CARRE },
  { image: IMAGES_VITRINE.code, cadre: CADRE_SLIDE },
  { image: IMAGES_VITRINE.vagues, cadre: CADRE_SLIDE },
];

const Slider = () => {
  const {
    emblaRef,
    courant,
    enPause,
    canPrev,
    canNext,
    goToPrev,
    goToNext,
    basculerPause,
    arreter,
  } = useCarrousel();

  return (
    <section
      aria-roledescription="carrousel"
      aria-label="Galerie d'images"
      className="w-full max-w-[1100px]"
    >
      {/* Premier au clavier comme au lecteur d'écran, avant les images et les flèches. */}
      <div className="mb-4 flex justify-center">
        <BoutonPause enPause={enPause} onClick={basculerPause} />
      </div>

      <div className="embla__viewport" ref={emblaRef}>
        {/* Muet pendant le défilement : chaque image couperait la lecture de la page. */}
        <div className="embla__container" aria-live={enPause ? "polite" : "off"}>
          {SLIDES.map(({ image, cadre }, rang) => (
            <div
              key={image.src}
              role="group"
              aria-label={`${rang + 1} sur ${SLIDES.length}`}
              aria-hidden={rang !== courant}
              className="embla__slide"
            >
              <img
                src={image.src}
                alt={image.alt}
                className={cadre}
                style={RAPPORT_DU_CADRE}
                loading={rang <= courant + 1 ? undefined : "lazy"}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={goToPrev}
          onFocus={arreter}
          // `aria-disabled` et non `disabled` : au bout, la flèche garde le focus clavier.
          aria-disabled={!canPrev}
          aria-label="Slide précédente"
          className={BOUTON_FLECHE}
        >
          <ChevronLeft size={20} strokeWidth={2.2} />
        </button>

        <button
          type="button"
          onClick={goToNext}
          onFocus={arreter}
          aria-disabled={!canNext}
          aria-label="Slide suivante"
          className={BOUTON_FLECHE}
        >
          <ChevronRight size={20} strokeWidth={2.2} />
        </button>
      </div>
    </section>
  );
};

export default Slider;
