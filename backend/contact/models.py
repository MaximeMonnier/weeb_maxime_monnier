from django.core.validators import MinLengthValidator
from django.db import models

# Au modèle : l'API et l'admin le refusent de même, le ModelSerializer reprend les validateurs.
LONGUEUR_MESSAGE_MIN = 10


class Contact(models.Model):
    """Message reçu par le formulaire de contact."""

    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)
    email = models.EmailField()
    subject = models.CharField(max_length=150)
    message = models.TextField(validators=[MinLengthValidator(LONGUEUR_MESSAGE_MIN)])

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.subject
