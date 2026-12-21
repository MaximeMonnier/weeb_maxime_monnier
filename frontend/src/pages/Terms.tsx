import PageLegale, {
  type SectionLegale,
} from "../components/common/Legal/PageLegale";
import TextLink from "../components/common/Navigation/TextLink";
import { CHEMINS, LIEN_CONTACT } from "../lib/navigation";

const SECTIONS: SectionLegale[] = [
  {
    titre: "Objet du site",
    contenu: (
      <>
        Weeb est un blog consacré au développement web. Il permet de lire des
        articles, d'écrire à l'équipe et, pour les personnes inscrites, de
        publier les leurs et de commenter ceux des autres. L'accès est gratuit et le restera : aucune
        fonctionnalité n'est réservée à un abonnement.
      </>
    ),
  },
  {
    titre: "Compte et accès",
    contenu: (
      <>
        La création d'un compte demande vos prénom, nom et adresse
        électronique, ainsi qu'un mot de passe. Le compte naît inactif : un
        administrateur doit l'ouvrir avant votre première connexion. Vous êtes
        ensuite responsable de la confidentialité de ce mot de passe et des
        publications faites depuis votre compte. Le site étant une
        démonstration, n'y déposez aucune information sensible et choisissez un
        mot de passe que vous n'utilisez nulle part ailleurs.
      </>
    ),
  },
  {
    titre: "Contenus publiés",
    contenu: (
      <>
        Vous restez propriétaire des textes et des images que vous publiez :
        aucun autre membre ne peut les modifier. Depuis son interface
        d'administration, l'équipe du projet peut les retirer, et corriger un
        article mais jamais un commentaire. Vous modifiez ou supprimez vous-même
        vos articles depuis leur page. L'auteur d'un article peut masquer les
        commentaires publiés sous celui-ci, et l'équipe du projet tout
        commentaire. Un article ou un commentaire publié porte le prénom et le
        nom de son auteur, à la vue de tous ; votre adresse électronique, elle,
        ne paraît nulle part sur le site. En publiant, vous garantissez que vos textes sont les vôtres, que
        vous avez le droit de publier vos images, et que les uns comme les
        autres ne portent atteinte à personne. Tout contenu illicite, injurieux
        ou contraire au droit d'auteur peut être retiré sans préavis.
      </>
    ),
  },
  {
    titre: "Propriété intellectuelle",
    contenu: (
      <>
        Le nom, les visuels et le code du site servent un projet pédagogique.
        Les images et les textes d'exemple ne sont pas libres de droits par
        défaut : ne les réutilisez pas sans vous être assuré de leur licence.
      </>
    ),
  },
  {
    titre: "Disponibilité",
    contenu: (
      <>
        Le site peut être interrompu, réinitialisé ou fermé à tout moment, sans
        avertissement et sans conservation des données saisies. Il n'est
        assorti d'aucune garantie de fonctionnement et sa responsabilité ne
        peut être engagée en cas de perte de contenu.
      </>
    ),
  },
  {
    titre: "Évolution et contact",
    contenu: (
      <>
        Ces conditions peuvent changer au fil du projet ; la date de mise à
        jour ci-dessus fait foi. Pour toute question, écrivez-nous par le{" "}
        <TextLink to={LIEN_CONTACT.to}>formulaire de contact</TextLink>
        . Le traitement de vos données est détaillé dans notre{" "}
        <TextLink to={CHEMINS.confidentialite}>politique de confidentialité</TextLink>
        .
      </>
    ),
  },
];

const Terms = () => {
  return (
    <PageLegale
      titre="Conditions d'utilisation"
      introduction={
        <>
          Weeb est un site de démonstration réalisé dans un cadre de formation.
          Il ne vend rien, ne propose aucun service payant et n'exploite
          commercialement aucune donnée. Les présentes conditions décrivent ce
          que vous pouvez en attendre, et ce que nous attendons de vous.
        </>
      }
      miseAJour="6 décembre 2026"
      sections={SECTIONS}
    />
  );
};

export default Terms;
