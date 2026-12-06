from django.conf import settings
from django.core.validators import MaxLengthValidator, MinLengthValidator
from django.db import models
from django.utils.text import Truncator

from articles.models import Article

# Au modèle : l'API et l'admin le refusent de même, le ModelSerializer reprend les validateurs.
# Le minimum laisse passer « Merci ! ».
LONGUEUR_COMMENTAIRE_MIN = 2
LONGUEUR_COMMENTAIRE_MAX = 2000


class Comment(models.Model):
    """Un commentaire laissé sous un article par un utilisateur."""

    article = models.ForeignKey(Article, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="comments",
    )
    content = models.TextField(
        validators=[MinLengthValidator(LONGUEUR_COMMENTAIRE_MIN), MaxLengthValidator(LONGUEUR_COMMENTAIRE_MAX)],
    )
    is_hidden = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        # Une conversation se lit du plus ancien au plus récent ; l'id départage deux dates égales.
        ordering = ["created_at", "id"]

    def __str__(self):
        # Le texte seul : la liste de l'admin montre déjà article et auteur, joints par list_select_related.
        return Truncator(self.content).chars(50)
