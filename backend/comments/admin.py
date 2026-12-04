from django.contrib import admin

from .models import Comment


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    """Lecture et masquage des commentaires dans l'admin Django."""

    list_display = ("__str__", "article", "author", "is_hidden", "created_at")
    list_editable = ("is_hidden",)
    list_filter = ("is_hidden", "created_at")
    list_select_related = ("article", "author")
    search_fields = ("content",)
