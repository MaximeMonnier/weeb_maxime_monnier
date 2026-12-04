from django.contrib import admin

from .models import Comment


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    """Gestion des commentaires dans l'admin Django ; la liste les masque d'une case."""

    list_display = ("__str__", "article", "author", "is_hidden", "created_at")
    list_editable = ("is_hidden",)
    list_filter = ("is_hidden", "created_at")
    list_select_related = ("article", "author")
    search_fields = ("content",)
