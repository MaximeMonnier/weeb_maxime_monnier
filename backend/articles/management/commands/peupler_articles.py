from pathlib import Path

from django.conf import settings
from django.core.files import File
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import CustomUser
from articles.models import Article, Category
from articles.texte import texte_brut

DEMO_AUTHOR_EMAIL = "auteur-demo@example.com"

# Hors de MEDIA_ROOT : versionnées, elles sont copiées dans le stockage, jamais servies d'ici.
COVERS_DIR = Path(__file__).resolve().parents[2] / "couvertures_demo"

# Jamais après « de » ou « à » ni sujet d'un verbe : « de le mode sombre » sortirait tel quel.
TOPICS = (
    ("l'accessibilité", "accessibilite.jpg", "design"),
    ("le mode sombre", "mode-sombre.jpg", "design"),
    ("la performance d'une page", "performance.jpg", "performance-et-referencement"),
    ("le référencement naturel", "referencement.jpg", "performance-et-referencement"),
    ("les formulaires", "formulaires.jpg", "qualite"),
    ("la typographie", "typographie.jpg", "design"),
    ("le design responsive", "responsive.jpg", "design"),
    ("les tests automatisés", "tests.jpg", "qualite"),
    ("la sécurité des mots de passe", "mots-de-passe.jpg", "securite-et-deploiement"),
    ("le déploiement continu", "deploiement.jpg", "securite-et-deploiement"),
)

CATEGORIES = (
    ("Design", "design"),
    ("Performance et référencement", "performance-et-referencement"),
    ("Qualité", "qualite"),
    ("Sécurité et déploiement", "securite-et-deploiement"),
)

ANGLES = (
    (
        "Premiers pas : {topic}",
        "\n\n".join((
            "Ce billet s'adresse à qui découvre {topic} et ne sait pas par où commencer. "
            "Plutôt qu'une liste exhaustive de règles, il propose trois habitudes simples à "
            "prendre dès la première maquette, puis un exercice à refaire sur un projet "
            "existant.",
            "## Pourquoi s'y mettre tôt",
            "Reporter un sujet comme {topic} en fin de projet coûte presque toujours plus cher "
            "que de l'intégrer dès le départ. Les choix faits dans les premières maquettes se "
            "retrouvent ensuite dans chaque écran : les corriger tard oblige à reprendre du "
            "code déjà relu, testé et livré.",
            "## Trois habitudes à prendre",
            "Rien d'héroïque ici : trois réflexes qui tiennent en quelques minutes par jour.",
            "- **Regarder avant d'écrire** : avant de coder un écran, prendre deux minutes "
            "pour se demander ce qu'il change pour {topic}.\n"
            "- **Noter ce qui coince** : une ligne dans le ticket suffit, elle évite de "
            "redécouvrir le même problème un mois plus tard.\n"
            "- **Montrer le résultat** : une capture ou une courte démonstration en revue de "
            "code rend le sujet concret pour toute l'équipe.",
            "## Un exercice pour commencer",
            "Choisissez une page existante de votre projet, la plus visitée de préférence. "
            "Relisez-la en gardant en tête {topic}, notez trois points à améliorer, puis "
            "corrigez le plus simple des trois. L'objectif n'est pas la perfection, mais un "
            "premier pas mesurable, que l'on pourra comparer au suivant.",
            "## En résumé",
            "Commencer petit, mais commencer tôt : c'est la seule règle à retenir de ce billet.",
        )),
    ),
    (
        "Cinq idées reçues sur {topic}",
        "\n\n".join((
            "Trop tôt, trop cher, trop technique : les objections contre {topic} reviennent "
            "dans presque toutes les équipes. La plupart ne résistent pourtant pas à un examen "
            "attentif. Nous en avons retenu cinq, entendues en réunion comme en revue de code.",
            "## Les cinq idées reçues",
            "1. **« C'est pour plus tard »** : plus tard, le code est écrit, relu et livré ; "
            "chaque correction coûte alors le double.\n"
            "2. **« Personne ne le demande »** : les utilisateurs signalent rarement ce qui "
            "leur manque, ils partent simplement.\n"
            "3. **« C'est le travail d'un spécialiste »** : les bases s'apprennent en quelques "
            "heures et couvrent l'essentiel des cas.\n"
            "4. **« Ça ralentit l'équipe »** : une fois l'habitude prise, le surcoût disparaît "
            "presque entièrement.\n"
            "5. **« Nos outils le font pour nous »** : un outil signale des erreurs, il ne "
            "prend aucune décision à notre place.",
            "## Ce qu'elles oublient",
            "Toutes ces objections traitent {topic} comme une option que l'on ajoute à la fin. "
            "En pratique, c'est une qualité du produit au même titre que sa vitesse ou sa "
            "clarté : elle se construit écran après écran, et se perd de la même façon.",
            "## Comment en parler en équipe",
            "Plutôt que de convaincre par principe, mieux vaut partir d'un exemple tiré du "
            "projet lui-même. Un écran corrigé, avec un avant et un après, pèse plus lourd "
            "qu'une présentation générale. C'est aussi l'occasion de fixer ensemble une règle "
            "simple, écrite dans le guide de contribution.",
            "## En résumé",
            "Une idée reçue tient rarement face à un exemple concret : commencez par en "
            "montrer un.",
        )),
    ),
    (
        "Retour d'expérience : {topic}",
        "\n\n".join((
            "Il y a six mois, notre équipe a choisi de traiter {topic} comme une priorité, et "
            "non plus comme une case à cocher en fin de sprint. Voici ce que ce choix a changé "
            "dans notre façon de travailler, et ce que nous ferions autrement.",
            "## Le point de départ",
            "Avant ce changement, le sujet n'apparaissait qu'en fin de projet, sous forme "
            "d'une liste de corrections faites dans l'urgence. Chacun savait qu'il aurait "
            "fallu s'y prendre plus tôt, mais personne n'en avait la responsabilité.",
            "## Ce qui a changé",
            "- **Les revues de code** : chaque demande de fusion précise désormais son effet "
            "sur {topic}.\n"
            "- **Les maquettes** : les cas difficiles sont dessinés dès le départ, plus "
            "seulement le cas idéal.\n"
            "- **Le dialogue avec les clients** : nous montrons les progrès à chaque "
            "démonstration, ce qui rend le sujet visible, donc défendable.",
            "## Ce qui n'a pas marché",
            "Notre première tentative reposait sur une longue liste de contrôle à cocher avant "
            "chaque livraison. Trop lourde, elle a vite été ignorée. Nous l'avons remplacée "
            "par trois questions courtes, posées en revue de code, qui suffisent à attraper "
            "l'essentiel.",
            "## Ce que nous ferions autrement",
            "Nous commencerions plus petit : un seul écran, une seule règle, et une mesure "
            "simple pour voir si la situation s'améliore. Le reste suit naturellement une "
            "fois que l'équipe a constaté le bénéfice.",
        )),
    ),
)

CLOSING = (
    "Cet article fait partie d'une série de démonstration, publiée pour remplir le blog "
    "pendant le développement du site Weeb. Son contenu est volontairement générique : il "
    "sert à vérifier la mise en forme du texte, l'extrait affiché sur les cartes et la "
    "pagination de la liste, pas à informer."
)


def demo_articles():
    """Les quadruplets (titre, contenu, photo, slug de catégorie), un par sujet et par angle."""
    return [
        (title.format(topic=topic), f"{body.format(topic=topic)}\n\n{CLOSING}", photo, category)
        for title, body in ANGLES
        for topic, photo, category in TOPICS
    ]


def demo_categories():
    """Les catégories par slug ; un nom changé dans l'admin est gardé, un slug changé fait échouer."""
    return {
        slug: Category.objects.get_or_create(slug=slug, defaults={"name": name})[0]
        for name, slug in CATEGORIES
    }


def attach_cover(article, photo):
    """Copie la photo dans le stockage : chaque article a son fichier, effaçable sans les autres."""
    with open(COVERS_DIR / photo, "rb") as source:
        article.cover.save(photo, File(source), save=False)


def demo_author():
    """Le compte qui signe les articles : inactif et sans mot de passe, nul ne s'y connecte."""
    author = CustomUser.objects.filter(email=DEMO_AUTHOR_EMAIL).first()
    if author is None:
        # Sans mot de passe, create_user en pose un inutilisable.
        author = CustomUser.objects.create_user(
            email=DEMO_AUTHOR_EMAIL, first_name="Auteur", last_name="Démo", is_active=False,
        )
    return author


def ranger(manquants, existants, category_of):
    """Range dans sa catégorie chaque article créé, et chaque existant qui n'en a aucune."""
    # Un article déjà rangé, même dans une autre catégorie, garde le choix de l'admin.
    Liaison = Article.categories.through
    rangees = set(
        Liaison.objects.filter(article__in=existants).values_list("article_id", flat=True)
    )
    categories = demo_categories()
    Liaison.objects.bulk_create(
        Liaison(article_id=a.pk, category_id=categories[category_of[a.title]].pk)
        for a in manquants + [a for a in existants if a.pk not in rangees]
    )


def synchroniser(attendus, posees):
    """Crée, réécrit et illustre les articles de démo dans la transaction ouverte ; `posees` reçoit chaque image copiée."""
    photo_of = {title: photo for title, _, photo, _ in attendus}
    content_of = {title: content for title, content, _, _ in attendus}
    category_of = {title: category for title, _, _, category in attendus}
    author = demo_author()
    # Un titre retiré de la liste n'est ni réécrit ni illustré.
    existants = list(author.articles.filter(title__in=photo_of))
    titres_existants = {a.title for a in existants}
    maintenant = timezone.now()
    # bulk_create ne passe pas par save() : la date de publication et le texte brut se posent ici.
    manquants = [
        Article(
            title=title, content=content, texte=texte_brut(content), author=author, published_at=maintenant,
        )
        for title, content, _, _ in attendus
        if title not in titres_existants
    ]
    reecrits = [a for a in existants if a.content != content_of[a.title]]
    for article in reecrits:
        article.content = content_of[article.title]
        article.texte = texte_brut(article.content)
    # Un article existant avant les images en reçoit une.
    sans_image = [a for a in existants if not a.cover]
    for article in manquants + sans_image:
        attach_cover(article, photo_of[article.title])
        posees.append(article.cover.name)
    Article.objects.bulk_create(manquants)
    # Même objet dans les deux listes : un article à réécrire et sans image n'y est qu'une fois.
    changes = set(reecrits + sans_image)
    # bulk_update ne passe pas par pre_save : auto_now ne s'applique pas.
    for article in changes:
        article.updated_at = maintenant
    Article.objects.bulk_update(changes, ["content", "texte", "cover", "updated_at"])
    ranger(manquants, existants, category_of)
    return manquants, reecrits, sans_image


class Command(BaseCommand):
    help = (
        "Publie ou réécrit les 30 articles de démonstration illustrés, sans doublon ; "
        "--production l'ouvre à une base de production."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--production",
            action="store_true",
            help="Autorise la commande quand DEBUG vaut False : base de production.",
        )

    def handle(self, *args, **options):
        # production.py fige DEBUG à False : seule l'option --production ouvre la commande à cette base.
        if not settings.DEBUG and not options["production"]:
            raise CommandError(
                "DEBUG vaut False : sans --production, cette commande ne peuple que la base "
                "de développement."
            )

        attendus = demo_articles()
        posees = []
        try:
            with transaction.atomic():
                manquants, reecrits, sans_image = synchroniser(attendus, posees)
        except Exception:
            # Annulée, la transaction laisserait sur le disque les copies qu'aucun article ne désigne.
            for nom in posees:
                default_storage.delete(nom)
            raise

        self.stdout.write(self.style.SUCCESS(
            f"{len(manquants)} article(s) publié(s), {len(reecrits)} réécrit(s), "
            f"{len(attendus) - len(manquants) - len(reecrits)} déjà à jour, "
            f"{len(manquants) + len(sans_image)} image(s) posée(s)."
        ))
