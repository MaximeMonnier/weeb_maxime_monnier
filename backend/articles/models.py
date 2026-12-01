from django.core.validators import MaxLengthValidator, MinLengthValidator
from django.db import models
from django.conf import settings

# Au modèle : l'API et l'admin le refusent de même, le ModelSerializer reprend les validateurs.
# Un TextField n'a pas de longueur en base : le maximum n'existe que par son validateur.
LONGUEUR_CONTENU_MIN = 10
LONGUEUR_CONTENU_MAX = 20000


class Article(models.Model):
    """Un article de blog, rédigé par un utilisateur."""

    title = models.CharField(max_length=200)
    content = models.TextField(
        validators=[MinLengthValidator(LONGUEUR_CONTENU_MIN), MaxLengthValidator(LONGUEUR_CONTENU_MAX)],
    )
    cover = models.ImageField(upload_to="articles/", blank=True)

    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="articles",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        # L'id départage deux dates égales : sinon la pagination peut montrer un article deux fois.
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.title

    def est_ecrit_par(self, user):
        """Vrai si `user` est connecté et auteur de l'article."""
        return user.is_authenticated and self.author_id == user.pk
