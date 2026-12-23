from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.db import transaction

from config.admin_sous_verrou import EnregistrementSousVerrou

from .models import CustomUser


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

    def delete_model(self, request, obj):
        self.delete_queryset(request, CustomUser.objects.filter(pk=obj.pk))

    def delete_queryset(self, request, queryset):
        with transaction.atomic():
            # Par id croissant : deux suppressions groupées ne s'attendent pas l'une l'autre.
            for pk in sorted(queryset.values_list("pk", flat=True)):
                CustomUser.objects.verrouiller(pk=pk)
            super().delete_queryset(request, queryset)
