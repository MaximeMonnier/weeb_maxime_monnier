from django.db import models
from rest_framework import serializers

from accounts.serializers import AuteurPublicField

from .couverture import (
    MESSAGES_COUVERTURE,
    CouvertureRefusee,
    controler_la_taille,
    preparer_couverture,
)
from .models import Article, Category
from .texte import sans_retour_chariot


class ContenuField(serializers.CharField):
    """Un texte long dont les sauts de ligne sont ramenés à un caractère avant les validateurs, donc avant les bornes."""

    def to_internal_value(self, data):
        return sans_retour_chariot(super().to_internal_value(data))


class CouvertureField(serializers.ImageField):
    """Une image jugée sur son contenu, enregistrée en WebP sous un nom tiré au hasard."""

    default_error_messages = MESSAGES_COUVERTURE

    def to_internal_value(self, data):
        try:
            # Avant Pillow : un fichier trop lourd n'est pas même ouvert.
            controler_la_taille(data)
            return preparer_couverture(super().to_internal_value(data))
        except CouvertureRefusee as refus:
            self.fail(refus.code)


class CategorySerializer(serializers.ModelSerializer):
    """Une catégorie telle que le public la lit : son nom et son slug, rien d'autre."""

    class Meta:
        model = Category
        fields = ("name", "slug")


class SlugDeCategorie(serializers.SlugRelatedField):
    """Un slug de catégorie ; un NUL est refusé sur le champ."""

    def to_internal_value(self, data):
        # psycopg lève un DataError que SlugRelatedField n'attrape pas : une 500.
        if isinstance(data, str) and "\x00" in data:
            self.fail("invalid")
        return super().to_internal_value(data)


class ChoixDeCategories(serializers.ManyRelatedField):
    """Une liste de slugs, bornée au nombre de catégories, où une chaîne vide ne désigne rien."""

    def to_internal_value(self, data):
        if isinstance(data, list):
            categories_existantes = Category.objects.count()
            # Borne avant la boucle : sans elle, chaque slug envoyé coûte une requête.
            if len(data) > categories_existantes:
                raise serializers.ValidationError(
                    f"Trop de catégories : il en existe {categories_existantes}."
                )
        return super().to_internal_value(data)

    def get_value(self, dictionary):
        valeur = super().get_value(dictionary)
        # Un FormData ne sait pas envoyer une liste vide : un client multipart envoie `category_slugs=""` pour tout retirer.
        if isinstance(valeur, list):
            return [slug for slug in valeur if slug != ""]
        return valeur


class ArticleSerializer(serializers.ModelSerializer):
    """Article complet, pour le détail et l'écriture."""

    # Tout TextField reçu du client passe par ContenuField : `content` est le seul exposé.
    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.TextField: ContenuField,
    }

    author = AuteurPublicField()
    # allow_null : un `cover` vide en multipart arrive en None, et retire l'image.
    cover = CouvertureField(required=False, allow_null=True)
    # Un booléen plutôt que l'id de l'auteur : rien d'autre ne sort sur lui.
    is_author = serializers.SerializerMethodField()
    categories = CategorySerializer(many=True, read_only=True)
    # Un nom à part de `categories` : lecture et écriture n'ont pas la même forme, un client ne renvoie pas l'objet lu.
    category_slugs = ChoixDeCategories(
        child_relation=SlugDeCategorie(slug_field="slug", queryset=Category.objects.all()),
        source="categories", write_only=True, required=False,
    )

    class Meta:
        model = Article
        fields = (
            "id", "title", "content", "cover", "author", "is_author", "status", "published_at",
            "categories", "category_slugs", "created_at", "updated_at",
        )
        read_only_fields = ("author", "published_at", "created_at", "updated_at")

    def get_is_author(self, article):
        """Vrai seulement si le lecteur connecté a écrit l'article."""
        request = self.context.get("request")
        return bool(request and article.est_ecrit_par(request.user))


class ArticleListSerializer(serializers.ModelSerializer):
    """L'article tel que la liste le rend : un extrait, jamais le texte entier."""

    author = AuteurPublicField()
    # Annotations d'ArticleViewSet, que ModelSerializer ne devine pas.
    excerpt = serializers.CharField(read_only=True)
    excerpt_truncated = serializers.BooleanField(read_only=True)
    categories = CategorySerializer(many=True, read_only=True)

    class Meta:
        model = Article
        fields = (
            "id", "title", "excerpt", "excerpt_truncated", "cover", "author", "status", "categories",
            "created_at",
        )
