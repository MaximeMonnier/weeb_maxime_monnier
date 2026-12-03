import Form from "../components/common/Contact/FormContact";
import Cadre from "../components/ui/Cadre/Cadre";
import HeroTitle from "../components/ui/Title/HeroTitle";
import TitreDOnglet from "../components/ui/Title/TitreDOnglet";

const Contact = () => {
  return (
    <div className="container-custom">
      <TitreDOnglet>Contact</TitreDOnglet>
      <div className="flex flex-col items-center justify-center">
        <div>
          <HeroTitle line1={<>Votre avis compte !</>} />
        </div>
        <div className="text-center w-full md:w-1/2 py-6">
          Votre retour est essentiel pour nous améliorer ! Partagez votre
          expérience, dites-nous ce que vous aimez et ce que nous pourrions
          améliorer. Vos suggestions nous aident à faire de ce blog une
          ressource toujours plus utile et enrichissante.
        </div>
        <Cadre largeur="2xl">
          <Form />
        </Cadre>
      </div>
    </div>
  );
};

export default Contact;
