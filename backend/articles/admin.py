from django import forms
from django.contrib import admin
from django.contrib.admin.views.main import ChangeList
from django.core.files.uploadedfile import UploadedFile

from config.admin_sous_verrou import EnregistrementSousVerrou

from .couverture import MESSAGES_COUVERTURE, CouvertureRefusee, preparer_couverture
from .models import Article, Category
from .texte import sans_retour_chariot


class ContenuAdminField(forms.CharField):
    """Saut de ligne ramené à un caractère dès la lecture : sinon un texte inchangé compterait comme changé."""

    def to_python(self, value):
        return sans_retour_chariot(super().to_python(value))


class ArticleAdminForm(forms.ModelForm):
    """Le formulaire de l'admin : une couverture subit les mêmes contrôles que par l'API."""

    class Meta:
        model = Article
        fields = ("title", "content", "cover", "author", "status", "categories")
        field_classes = {"content": ContenuAdminField}

    def clean_cover(self):
        fichier = self.cleaned_data["cover"]
        # Une image gardée ou retirée n'est pas un envoi : rien à contrôler.
        if not isinstance(fichier, UploadedFile):
            return fichier
        # La taille se juge après Pillow, que le champ de Django impose : l'admin est réservé au personnel.
        try:
            return preparer_couverture(fichier)
        except CouvertureRefusee as refus:
            message = MESSAGES_COUVERTURE.get(refus.code) or self.fields["cover"].error_messages[refus.code]
            raise forms.ValidationError(message, code=refus.code)


class ListeSansTexte(ChangeList):
    """La liste des articles, sans leurs textes, qu'elle n'affiche pas ; la fiche, elle, les lit."""

    def get_queryset(self, *args, **kwargs):
        return super().get_queryset(*args, **kwargs).defer("content", "texte")


@admin.register(Article)
class ArticleAdmin(EnregistrementSousVerrou, admin.ModelAdmin):
    """Gestion des articles dans l'admin Django."""

    form = ArticleAdminForm
    # list_display ne montre pas les catégories : une requête de plus par ligne.
    list_display = ("title", "author", "status", "published_at", "cover", "created_at", "updated_at")
    readonly_fields = ("published_at",)
    # Sinon ChangeList fait un select_related() nu, qui joindrait toute clé étrangère non nulle.
    list_select_related = ("author",)
    # Seuls les auteurs au filtre, et un champ à recherche : ni l'un ni l'autre ne charge tous les comptes.
    list_filter = ("status", "created_at", ("author", admin.RelatedOnlyFieldListFilter), "categories")
    # La recherche exige le droit de voir les comptes.
    autocomplete_fields = ("author",)
    filter_horizontal = ("categories",)
    search_fields = ("title", "content")

    def get_changelist(self, request, **kwargs):
        return ListeSansTexte


@admin.register(Category)
class CategoryAdmin(EnregistrementSousVerrou, admin.ModelAdmin):
    """Gestion des catégories dans l'admin Django."""

    list_display = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}
    search_fields = ("name",)
