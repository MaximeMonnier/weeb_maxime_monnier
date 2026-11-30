from rest_framework import serializers
from .models import Contact

LONGUEUR_MESSAGE_MAX = 5000


class ContactSerializer(serializers.ModelSerializer):
    """Valide les données d'un message de contact."""

    class Meta:
        model = Contact
        fields = ("id", "first_name", "last_name", "email", "subject", "message", "created_at")
        read_only_fields = ("created_at",)
        # Ici et non au modèle : un TextField n'a pas de longueur en base, rien à migrer.
        extra_kwargs = {"message": {"max_length": LONGUEUR_MESSAGE_MAX}}

