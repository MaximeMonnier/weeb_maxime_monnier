from pathlib import Path

from django.conf import settings
from django.core.files import File
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import CustomUser
from articles.demonstration import CATEGORIES, demo_articles
from articles.models import Article, Category
from articles.texte import texte_brut

DEMO_AUTHOR_EMAIL = "auteur-demo@example.com"

# Hors de MEDIA_ROOT : versionnées, elles sont copiées dans le stockage, jamais servies d'ici.
COVERS_DIR = Path(__file__).resolve().parents[2] / "couvertures_demo"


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
    author = CustomUser.objects.verrouiller(email=DEMO_AUTHOR_EMAIL)
    if author is None:
        # Sans mot de passe, create_user en pose un inutilisable.
        return CustomUser.objects.create_user(
            email=DEMO_AUTHOR_EMAIL, first_name="Auteur", last_name="Démo", is_active=False,
        )
    # L'adresse est publique dans le dépôt : un compte ouvert est celui d'un tiers.
    if author.is_active or author.has_usable_password():
        raise CommandError(
            f"Le compte {DEMO_AUTHOR_EMAIL} est ouvert : il ne peut pas signer les articles de démonstration."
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


def illustrer(articles, photo_of, posees):
    """Copie son image sur chaque article, sans l'enregistrer ; `posees` reçoit chaque fichier écrit."""
    for article in articles:
        attach_cover(article, photo_of[article.title])
        posees.append(article.cover.name)


def creer_les_manquants(attendus, existants, author, posees, maintenant):
    """Crée, illustré, chaque article attendu que l'auteur n'a pas encore."""
    titres_existants = {a.title for a in existants}
    # bulk_create ne passe pas par save() : la date de publication et le texte brut se posent ici.
    manquants = [
        Article(
            title=title, content=content, texte=texte_brut(content), author=author, published_at=maintenant,
        )
        for title, content, _, _ in attendus
        if title not in titres_existants
    ]
    illustrer(manquants, {title: photo for title, _, photo, _ in attendus}, posees)
    Article.objects.bulk_create(manquants)
    return manquants


def reecrire(existants, attendus):
    """Remet le texte attendu sur chaque article qui s'en écarte, sans l'enregistrer."""
    content_of = {title: content for title, content, _, _ in attendus}
    reecrits = [a for a in existants if a.content != content_of[a.title]]
    for article in reecrits:
        article.content = content_of[article.title]
        article.texte = texte_brut(article.content)
    return reecrits


def synchroniser(attendus, posees):
    """Crée, réécrit et illustre les articles de démo dans la transaction ouverte ; `posees` reçoit chaque image copiée."""
    photo_of = {title: photo for title, _, photo, _ in attendus}
    category_of = {title: category for title, _, _, category in attendus}
    author = demo_author()
    # Un titre retiré de la liste n'est ni réécrit ni illustré.
    # Sous verrou, sinon ce qui change entre cette lecture et l'écriture serait écrasé ;
    # par id croissant, comme une suppression groupée : dans l'ordre inverse, les deux s'attendraient.
    existants = list(author.articles.select_for_update().filter(title__in=photo_of).order_by("pk"))
    maintenant = timezone.now()
    manquants = creer_les_manquants(attendus, existants, author, posees, maintenant)
    reecrits = reecrire(existants, attendus)
    # Un article existant avant les images en reçoit une.
    sans_image = [a for a in existants if not a.cover]
    illustrer(sans_image, photo_of, posees)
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
