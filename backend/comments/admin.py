from django.contrib import admin

from config.admin_sous_verrou import EnregistrementSousVerrou

from .models import Comment


@admin.register(Comment)
class CommentAdmin(EnregistrementSousVerrou, admin.ModelAdmin):
    """Gestion des commentaires dans l'admin Django ; la liste les masque d'une case."""

    # updated_at : la date du dernier masquage ou rétablissement, seule écriture possible ici.
    list_display = ("__str__", "article", "author", "is_hidden", "created_at", "updated_at")
    list_editable = ("is_hidden",)
    list_filter = ("is_hidden", "created_at")
    list_select_related = ("article", "author")
    search_fields = ("content",)
    # Un commentaire s'écrit sur le site, sous le nom de son auteur : l'admin ne le réécrit ni ne le crée.
    readonly_fields = ("article", "author", "content", "created_at", "updated_at")

    def get_queryset(self, request):
        # La liste et la fiche n'affichent que le titre de l'article.
        return super().get_queryset(request).defer("article__content", "article__texte")

    def has_add_permission(self, request):
        return False
