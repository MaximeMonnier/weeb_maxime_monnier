import FormSubscribe from "../components/common/Subscribe/FormSubscribe";
import Cadre from "../components/ui/Cadre/Cadre";
import HeroTitle from "../components/ui/Title/HeroTitle";
import TitreDOnglet from "../components/ui/Title/TitreDOnglet";

const Subscribe = () => {
  return (
    <div className="container-custom">
      <TitreDOnglet>Inscription</TitreDOnglet>
      <div className="flex flex-col items-center justify-center">
        <div>
          <HeroTitle
            line1={
              <>
                Rejoignez <span className="text-accent">Weeb</span>
              </>
            }
            line2="Créez votre compte gratuitement"
          />
        </div>

        <Cadre largeur="2xl">
          <FormSubscribe />
        </Cadre>
      </div>
    </div>
  );
};

export default Subscribe;
