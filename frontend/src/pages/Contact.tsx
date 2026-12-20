import FormContact from "../components/common/Contact/FormContact";
import PageFormulaire from "../components/ui/Cadre/PageFormulaire";

const Contact = () => {
  return (
    <PageFormulaire
      onglet="Contact"
      line1="Votre avis compte !"
      introduction={
        <div className="text-center w-full md:w-1/2 py-6">
          Votre retour est essentiel pour nous améliorer ! Partagez votre
          expérience, dites-nous ce que vous aimez et ce que nous pourrions
          améliorer. Vos suggestions nous aident à faire de ce blog une
          ressource toujours plus utile et enrichissante.
        </div>
      }
      largeur="2xl"
    >
      <FormContact />
    </PageFormulaire>
  );
};

export default Contact;
