import FormLogin from "../components/common/Login/FormLogin";
import PageFormulaire from "../components/ui/Cadre/PageFormulaire";

const Login = () => {
  return (
    <PageFormulaire
      onglet="Connexion"
      line1={
        <>
          Bienvenue sur <span className="text-accent">Weeb</span>
        </>
      }
      line2="Connectez-vous pour continuer"
    >
      <FormLogin />
    </PageFormulaire>
  );
};

export default Login;
