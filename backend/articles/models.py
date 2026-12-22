from django.contrib.postgres.indexes import GinIndex
from django.contrib.postgres.search import SearchVector
from django.core.validators import MaxLengthValidator, MinLengthValidator
from django.db import models
from django.conf import settings
from django.utils import timezone

from .texte import texte_brut

# Au modèle : l'API et l'admin le refusent de même, le ModelSerializer reprend les validateurs.
# Un TextField n'a pas de longueur en base : le maximum n'existe que par son validateur.
LONGUEUR_CONTENU_MIN = 10
LONGUEUR_CONTENU_MAX = 20000


def sans_retour_chariot(texte):
    """Ramène le saut de ligne d'un formulaire (retour chariot + saut de ligne) à un seul caractère, comme les bornes le comptent."""
    return texte.replace("\r\n", "\n")

CONFIG_DE_RECHERCHE = "french"

# Lu par l'index et par la vue : PostgreSQL n'emploie l'index que si les deux expressions sont identiques.
VECTEUR_DE_RECHERCHE = (
    SearchVector("title", weight="A", config=CONFIG_DE_RECHERCHE)
    + SearchVector("content", weight="B", config=CONFIG_DE_RECHERCHE)
)


class ArticleQuerySet(models.QuerySet):
    """Qui voit quoi : la règle de visibilité des brouillons s'écrit ici, une fois."""

    def publies(self):
        return self.filter(status=Article.Statut.PUBLIE)

    def visibles_par(self, user):
        """Les articles publiés, plus les brouillons de `user` s'il est connecté."""
        if not user.is_authenticated:
            return self.publies()
        return self.publies() | self.filter(author=user)


class Category(models.Model):
    """Une catégorie qui range les articles ; son slug sert d'adresse au filtre `?category=`."""

    name = models.CharField(max_length=60, unique=True)
    slug = models.SlugField(max_length=60, unique=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "catégorie"

    def __str__(self):
        return self.name


class Article(models.Model):
    """Un article de blog, rédigé par un utilisateur."""

    objects = ArticleQuerySet.as_manager()

    title = models.CharField(max_length=200)
    content = models.TextField(
        validators=[MinLengthValidator(LONGUEUR_CONTENU_MIN), MaxLengthValidator(LONGUEUR_CONTENU_MAX)],
    )
    # Le contenu sans Markdown, posé par save() : l'extrait des listes se coupe dessus.
    texte = models.TextField(db_default="", blank=True, editable=False)
    cover = models.ImageField(upload_to="articles/", blank=True)

    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="articles",
    )

    class Statut(models.TextChoices):
        BROUILLON = "draft", "Brouillon"
        PUBLIE = "published", "Publié"

    # Publié par défaut : un article créé sans statut (API, démonstration) reste public.
    status = models.CharField(max_length=10, choices=Statut.choices, default=Statut.PUBLIE)
    # Posé par le serveur, jamais reçu du client ; repasser en brouillon ne l'efface pas.
    published_at = models.DateTimeField(null=True, blank=True, editable=False)

    # Facultatives : un article existant ou créé sans `category_slugs` n'en a aucune.
    categories = models.ManyToManyField(Category, related_name="articles", blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        # Par création et non par published_at : un brouillon publié tard garde sa date d'écriture (choix du 2026-12-06).
        # L'id départage deux dates égales : sinon la pagination peut montrer un article deux fois.
        ordering = ["-created_at", "-id"]
        # bulk_create et update() passent à côté de save() : la base refuse un publié sans date.
        constraints = [
            models.CheckConstraint(
                condition=models.Q(status="draft") | models.Q(published_at__isnull=False),
                name="article_publie_date",
            ),
        ]
        indexes = [GinIndex(VECTEUR_DE_RECHERCHE, name="article_recherche_idx")]

    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        if self.status == self.Statut.PUBLIE and self.published_at is None:
            self.published_at = timezone.now()
        self.texte = texte_brut(self.content)
        super().save(*args, **kwargs)

    def est_ecrit_par(self, user):
        """Vrai si `user` est connecté et auteur de l'article."""
        return user.is_authenticated and self.author_id == user.pk
