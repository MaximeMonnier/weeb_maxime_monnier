from django.core.validators import MaxLengthValidator, MinLengthValidator
from django.db import models

# Au modèle : l'API et l'admin le refusent de même, le ModelSerializer reprend les validateurs.
# Un TextField n'a pas de longueur en base : le maximum n'existe que par son validateur.
LONGUEUR_MESSAGE_MIN = 10
LONGUEUR_MESSAGE_MAX = 5000


class Contact(models.Model):
    """Message reçu par le formulaire de contact."""

    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)
    email = models.EmailField()
    subject = models.CharField(max_length=150)
    message = models.TextField(
        validators=[MinLengthValidator(LONGUEUR_MESSAGE_MIN), MaxLengthValidator(LONGUEUR_MESSAGE_MAX)],
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.subject
