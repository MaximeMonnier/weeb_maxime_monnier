import PageLegale, {
  type SectionLegale,
} from "../components/common/Legal/PageLegale";
import TextLink from "../components/common/Navigation/TextLink";
import { CHEMINS, LIEN_CONTACT } from "../lib/navigation";

const SECTIONS: SectionLegale[] = [
  {
    titre: "Ce que nous collectons",
    contenu: (
      <>
        À la création d'un compte : vos prénom, nom et adresse électronique,
        ainsi qu'un mot de passe, ce dernier n'étant jamais enregistré en clair.
        À l'envoi du formulaire de contact : vos prénom, nom et adresse
        électronique, le sujet et le message. À l'enregistrement d'un article,
        brouillon compris : son titre, son texte, l'image qui l'illustre si vous
        en joignez une, et le compte qui en est l'auteur. L'image perd à la
        réception ses métadonnées, comme la date, le lieu ou l'appareil de la
        prise de vue ; remplacée ou retirée, elle est effacée du serveur, et
        elle disparaît avec l'article comme avec le compte. À l'envoi d'un
        commentaire : son texte, l'article commenté et le compte qui l'écrit.
        Nous ne demandons rien d'autre : ni date de naissance, ni téléphone, ni
        adresse postale. Le serveur relève toutefois votre adresse IP quand vous
        vous connectez, vous inscrivez, demandez un nouveau mot de passe ou nous
        écrivez, pour limiter les essais répétés, et ses journaux techniques
        notent à chaque visite cette adresse, la page demandée, l'heure et le
        navigateur utilisé.
      </>
    ),
  },
  {
    titre: "À quoi elles servent",
    contenu: (
      <>
        L'adresse électronique identifie votre compte à la connexion et reçoit,
        si vous le demandez, le lien de réinitialisation de votre mot de passe,
        ainsi qu'un avis si quelqu'un tente de s'inscrire avec elle ; elle n'est
        affichée nulle part sur le site. Les prénom et nom du compte signent les
        articles et les commentaires que vous publiez, et tout visiteur les
        voit : ce sont les seuls endroits du site où ils paraissent en dehors de
        l'interface d'administration. Ceux du formulaire de contact nous servent
        à vous répondre, avec votre message. Ne publiez ni article ni
        commentaire si vous ne souhaitez pas rendre votre prénom et votre nom
        publics.
      </>
    ),
  },
  {
    titre: "Ce qui reste sur votre appareil",
    contenu: (
      <>
        Le site ne dépose aucun cookie publicitaire et ne mesure pas l'audience.
        Votre navigateur conserve seulement trois choses dans son stockage local :
        les jetons qui maintiennent votre session ouverte, l'écart d'horloge entre
        votre appareil et le serveur, qui sert à savoir si ces jetons sont encore
        valables, et votre préférence de thème clair ou sombre si vous l'avez
        changée. Les jetons et l'écart sont effacés à la déconnexion ; une session
        qui expire sans déconnexion peut les laisser en place jusqu'à la
        connexion suivante.
      </>
    ),
  },
  {
    titre: "Qui y a accès",
    contenu: (
      <>
        Les données restent sur le serveur qui héberge le site et ne sont cédées
        à aucun tiers. L'équipe du projet y accède par l'interface
        d'administration, comptes, articles et commentaires compris, pour le
        faire fonctionner. Une seule information est publique : le prénom et le
        nom qui signent un article ou un commentaire, lisibles par tout visiteur
        du blog. Les courriers électroniques de réinitialisation et d'avis
        d'inscription transitent par un serveur d'envoi, qui ne reçoit que votre
        adresse et le message lui-même.
      </>
    ),
  },
  {
    titre: "Combien de temps",
    contenu: (
      <>
        Les comptes, les articles et les commentaires sont conservés tant que le
        compte existe ; un commentaire masqué par l'auteur de l'article ou par
        l'équipe reste en base sans être montré, et disparaît avec l'article ou
        le compte. Les messages de contact le sont 90 jours, puis supprimés.
        L'adresse IP relevée pour limiter les essais répétés est effacée au bout
        de deux jours au plus ; les journaux techniques ne servent qu'à
        surveiller le site et à comprendre une panne, sans durée de conservation
        fixe. L'hébergeur fait aussi des copies du serveur, pour le rétablir
        après un incident : une donnée effacée du site peut y rester quelque
        temps. S'agissant d'un site de démonstration, la base peut être
        réinitialisée à tout moment : ne comptez pas sur lui pour conserver quoi
        que ce soit.
      </>
    ),
  },
  {
    titre: "Vos droits",
    contenu: (
      <>
        Membre, vous supprimez vous-même votre compte, articles et commentaires
        compris, depuis la page{" "}
        <TextLink to={CHEMINS.suppressionDuCompte}>Supprimer mon compte</TextLink>
        . Pour consulter ou corriger vos données, et pour toute autre demande,
        écrivez-nous par le{" "}
        <TextLink to={LIEN_CONTACT.to}>formulaire de contact</TextLink> : la
        demande est traitée sans condition. Les règles d'usage du site sont
        décrites dans nos{" "}
        <TextLink to={CHEMINS.conditions}>conditions d'utilisation</TextLink>
        .
      </>
    ),
  },
];

const Privacy = () => {
  return (
    <PageLegale
      titre="Politique de confidentialité"
      introduction={
        <>
          Weeb est un site de démonstration réalisé dans un cadre de formation.
          Vos données ne sont ni vendues, ni louées, ni cédées à un tiers, et ne
          servent à aucune publicité : elles n'existent que pour faire
          fonctionner le site.
        </>
      }
      miseAJour="22 décembre 2026"
      sections={SECTIONS}
    />
  );
};

export default Privacy;
