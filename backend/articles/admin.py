from django import forms
from django.contrib import admin
from django.core.files.uploadedfile import UploadedFile

from .models import Article
from .serializers import (
    MESSAGES_COUVERTURE,
    TAILLE_COUVERTURE_MAX,
    CouvertureRefusee,
    preparer_couverture,
)


class ArticleAdminForm(forms.ModelForm):
    """Le formulaire de l'admin : une couverture subit les mêmes contrôles que par l'API."""

    class Meta:
        model = Article
        fields = ("title", "content", "cover", "author")

    def clean_cover(self):
        fichier = self.cleaned_data["cover"]
        # Une image gardée ou retirée n'est pas un envoi : rien à contrôler.
        if not isinstance(fichier, UploadedFile):
            return fichier
        # Après Pillow, que le champ de Django impose : l'admin est réservé au personnel.
        if fichier.size > TAILLE_COUVERTURE_MAX:
            raise forms.ValidationError(MESSAGES_COUVERTURE["trop_lourde"], code="trop_lourde")
        try:
            return preparer_couverture(fichier)
        except CouvertureRefusee as refus:
            if refus.code == "invalid_image":
                raise forms.ValidationError(
                    self.fields["cover"].error_messages["invalid_image"], code=refus.code,
                )
            raise forms.ValidationError(MESSAGES_COUVERTURE[refus.code], code=refus.code)


@admin.register(Article)
class ArticleAdmin(admin.ModelAdmin):
    """Gestion des articles dans l'admin Django."""

    form = ArticleAdminForm
    list_display = ("title", "author", "cover", "created_at", "updated_at")
    # Sinon ChangeList fait un select_related() nu, qui joindrait toute clé étrangère non nulle.
    list_select_related = ("author",)
    list_filter = ("created_at", "author")
    search_fields = ("title", "content")
