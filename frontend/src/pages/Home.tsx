import HeroBanner from "../components/common/Home/HeroBanner";
import BrandBanner from "../components/common/Home/BrandBanner";
import FeatureBlock from "../components/common/Home/FeatureBlock";
import { IMAGES_VITRINE } from "../components/common/Vitrine/images";
import Slider from "../components/common/Home/Slider";
import TitreDOnglet from "../components/ui/Title/TitreDOnglet";
import { LIEN_BLOG } from "../lib/navigation";

const Home = () => {
  return (
    <>
      <TitreDOnglet>Accueil</TitreDOnglet>
      <HeroBanner />
      <div className="container-custom flex justify-center py-30">
        <Slider />
      </div>
      <BrandBanner />
      <FeatureBlock
        eyebrow="Des ressources pour tous les niveaux"
        titleLine1={
          <>
            <span className="text-accent">Apprenez</span> et
          </>
        }
        titleLine2="progressez"
        description="Que vous débutiez en développement web ou que vous soyez un expert cherchant à approfondir vos connaissances, nous vous proposons des tutoriels, guides et bonnes pratiques pour apprendre efficacement."
        ctaLabel="Explorer les ressources"
        to={LIEN_BLOG.to}
        imageSrc={IMAGES_VITRINE.vagues.src}
        imageAlt={IMAGES_VITRINE.vagues.alt}
      />

      <FeatureBlock
        eyebrow="Le web, un écosystème en constante évolution"
        titleLine1={
          <>
            Restez informé des <br />
            dernières <span className="text-accent">tendances</span>
          </>
        }
        description="Chaque semaine, nous analysons les nouveautés du web (frameworks, outils et standards) pour vous dire ce qui mérite votre attention et ce qui peut attendre."
        ctaLabel="Lire les articles récents"
        to={LIEN_BLOG.to}
        imageSrc={IMAGES_VITRINE.carres.src}
        imageAlt={IMAGES_VITRINE.carres.alt}
        reverse
      />
    </>
  );
};

export default Home;
