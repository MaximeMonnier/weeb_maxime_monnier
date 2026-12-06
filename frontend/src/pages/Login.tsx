import FormLogin from "../components/common/Login/FormLogin";
import Cadre from "../components/ui/Cadre/Cadre";
import HeroTitle from "../components/ui/Title/HeroTitle";
import TitreDOnglet from "../components/ui/Title/TitreDOnglet";

const Login = () => {
  return (
    <div className="container-custom">
      <TitreDOnglet>Connexion</TitreDOnglet>
      <div className="flex flex-col items-center justify-center">
        <div>
          <HeroTitle
            line1={
              <>
                Bienvenue sur <span className="text-accent">Weeb</span>
              </>
            }
            line2="Connectez-vous pour continuer"
          />
        </div>

        <Cadre>
          <FormLogin />
        </Cadre>
      </div>
    </div>
  );
};

export default Login;
