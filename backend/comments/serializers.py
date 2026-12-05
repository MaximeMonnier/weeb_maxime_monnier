from rest_framework import serializers

from .models import Comment


class CommentSerializer(serializers.ModelSerializer):
    """Un commentaire tel que le public le lit ; is_hidden ne sort pas, un masqué n'est jamais rendu."""

    # Le nom public, jamais __str__ : il rendrait l'email de chaque auteur.
    author = serializers.CharField(source="author.public_name", read_only=True)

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
