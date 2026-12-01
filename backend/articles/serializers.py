from rest_framework import serializers

from .couverture import (
    MESSAGES_COUVERTURE,
    CouvertureRefusee,
    controler_la_taille,
    preparer_couverture,
)
from .models import Article

LONGUEUR_CONTENU_MAX = 20000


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


class ArticleSerializer(serializers.ModelSerializer):
    """Article complet, pour le détail et l'écriture."""

    # Jamais __str__, qui rend l'email : le blog se lit sans authentification.
    author = serializers.CharField(source="author.public_name", read_only=True)
    # allow_null : un `cover` vide en multipart arrive en None, et retire l'image.
    cover = CouvertureField(required=False, allow_null=True)
    # Un booléen plutôt que l'id de l'auteur : rien d'autre ne sort sur lui.
    is_author = serializers.SerializerMethodField()

    class Meta:
        model = Article
        fields = (
            "id", "title", "content", "cover", "author", "is_author", "created_at", "updated_at",
        )
        read_only_fields = ("author", "created_at", "updated_at")
        # Le maximum ici : un TextField n'a pas de longueur en base. Le minimum vit au modèle.
        extra_kwargs = {"content": {"max_length": LONGUEUR_CONTENU_MAX}}

    def get_is_author(self, article):
        """Vrai seulement si le lecteur connecté a écrit l'article."""
        request = self.context.get("request")
        return bool(request and article.est_ecrit_par(request.user))


class ArticleListSerializer(serializers.ModelSerializer):
    """L'article tel que la liste le rend : un extrait, jamais le texte entier."""

    author = serializers.CharField(source="author.public_name", read_only=True)
    # Annotations d'ArticleViewSet, que ModelSerializer ne devine pas.
    excerpt = serializers.CharField(read_only=True)
    excerpt_truncated = serializers.BooleanField(read_only=True)

    class Meta:
        model = Article
        fields = ("id", "title", "excerpt", "excerpt_truncated", "cover", "author", "created_at")
