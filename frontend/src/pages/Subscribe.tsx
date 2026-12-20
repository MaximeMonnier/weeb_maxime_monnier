import FormSubscribe from "../components/common/Subscribe/FormSubscribe";
import PageFormulaire from "../components/ui/Cadre/PageFormulaire";

const Subscribe = () => {
  return (
    <PageFormulaire
      onglet="Inscription"
      line1={
        <>
          Rejoignez <span className="text-accent">Weeb</span>
        </>
      }
      line2="Créez votre compte gratuitement"
      largeur="2xl"
    >
      <FormSubscribe />
    </PageFormulaire>
  );
};

export default Subscribe;
