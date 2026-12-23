from django.contrib import admin
from django.contrib.admin.forms import AdminPasswordChangeForm
from django.contrib.admin.utils import unquote
from django.contrib.auth.admin import UserAdmin
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.utils.decorators import method_decorator
from django.views.decorators.debug import sensitive_post_parameters

from config.admin_sous_verrou import EnregistrementSousVerrou

from .models import CustomUser


class ChangementDeSonMotDePasse(AdminPasswordChangeForm):
    """« Modifier le mot de passe » de l'admin, pour son propre compte."""

    def save(self, commit=True):
        # Django réécrirait tout le compte : désactivé pendant la requête, il redeviendrait actif.
        with transaction.atomic():
            actuel = CustomUser.objects.verrouiller(pk=self.user.pk, is_active=True)
            # L'ancien mot de passe a été jugé avant le verrou : changé depuis, il ne vaut plus.
            if actuel is None or actuel.password != self.user.password:
                raise PermissionDenied
            self.user.changer_le_mot_de_passe(self.cleaned_data["new_password1"])
        return self.user


admin.site.password_change_form = ChangementDeSonMotDePasse


@admin.register(CustomUser)
class CustomUserAdmin(EnregistrementSousVerrou, UserAdmin):
    """Affichage des utilisateurs dans l'admin Django (et validation des comptes)."""

    # UserAdmin décrit un modèle à username : ses deux listes de champs sont à réécrire.
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Identité", {"fields": ("first_name", "last_name")}),
        (
            "Permissions",
            {
                "fields": (
                    "is_active",
                    "is_staff",
                    "is_superuser",
                    "groups",
                    "user_permissions",
                )
            },
        ),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": (
                    "email",
                    "first_name",
                    "last_name",
                    "usable_password",
                    "password1",
                    "password2",
                ),
            },
        ),
    )

    list_display = ("email", "first_name", "last_name", "is_active", "is_staff")
    list_filter = ("is_active", "is_staff")
    search_fields = ("email", "first_name", "last_name")
    ordering = ("email",)  # UserAdmin trierait sur username
    # L'admin valide un compte en un clic, depuis la liste.
    list_editable = ("is_active",)

    # Le décorateur de Django, repris : un échec avant son appel masque aussi les mots de passe du rapport.
    @method_decorator(sensitive_post_parameters())
    def user_change_password(self, request, id, form_url=""):
        with transaction.atomic():
            # Django réécrit tout le compte qu'il charge : verrouillé d'abord, il le lit à jour.
            # no_key, comme EnregistrementSousVerrou : sinon deux administrateurs s'attendraient.
            if request.method == "POST":
                compte = self.get_object(request, unquote(id))
                if compte is not None:
                    CustomUser.objects.select_for_update(no_key=True).filter(pk=compte.pk).first()
            return super().user_change_password(request, id, form_url)

    def delete_model(self, request, obj):
        self.delete_queryset(request, CustomUser.objects.filter(pk=obj.pk))

    def delete_queryset(self, request, queryset):
        with transaction.atomic():
            # Par id croissant : deux suppressions groupées ne s'attendent pas l'une l'autre.
            for pk in sorted(queryset.values_list("pk", flat=True)):
                CustomUser.objects.verrouiller(pk=pk)
            super().delete_queryset(request, queryset)
