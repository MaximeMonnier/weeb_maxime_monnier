from rest_framework import serializers

from accounts.serializers import AuteurPublicField

from .models import Comment


class CommentSerializer(serializers.ModelSerializer):
    """Un commentaire tel que le public le lit ; is_hidden ne sort pas, un masqué n'est jamais rendu."""

    author = AuteurPublicField()

    class Meta:
        model = Comment
        fields = ("id", "content", "author", "created_at")
        read_only_fields = ("created_at",)


class CommentModerationSerializer(serializers.ModelSerializer):
    """Le seul champ que la modération change : le texte et l'auteur ne se modifient pas ici."""

    class Meta:
        model = Comment
        fields = ("id", "is_hidden")
        read_only_fields = ("id",)
