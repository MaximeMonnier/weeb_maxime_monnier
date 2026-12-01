import HeroBanner from "../components/common/Home/HeroBanner";
import BrandBanner from "../components/common/Home/BrandBanner";
import FeatureBlock from "../components/common/Home/FeatureBlock";
import Image4 from "../assets/img/img4.jpg";
import Image2 from "../assets/img/img2.png";
import Slider from "../components/common/Home/Slider";
import { LIEN_BLOG } from "../lib/navigation";

const Home = () => {
  return (
    <>
      <header>
        <HeroBanner />
      </header>
      <div>
        <div className="container-custom flex justify-center py-30">
          <Slider />
        </div>
        <BrandBanner />
        <div>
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
            ctaHref={LIEN_BLOG.to}
            imageSrc={Image4}
            imageAlt="Vagues abstraites aux teintes violettes, bleues et orangées"
            reverse={false}
          />

          <FeatureBlock
            eyebrow="Le web, un écosystème en constante évolution"
            titleLine1={
              <>
                Restez informé des <br />
                dernières <span className="text-accent">tendances</span>
              </>
            }
            description="Chaque semaine, nous analysons les nouveautés du web — frameworks, outils et standards — pour vous dire ce qui mérite votre attention et ce qui peut attendre."
            ctaLabel="Lire les articles récents"
            ctaHref={LIEN_BLOG.to}
            imageSrc={Image2}
            imageAlt="Composition graphique de carrés violets superposés autour d'un carré rose"
            reverse={true}
          />
        </div>
      </div>
    </>
  );
};

export default Home;
