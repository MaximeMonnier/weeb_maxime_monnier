from django.contrib import admin
from .models import Contact


@admin.register(Contact)
class ContactAdmin(admin.ModelAdmin):
    """Lecture et suppression des messages de contact dans l'admin Django."""

    list_display = ("subject", "first_name", "last_name", "email", "created_at")
    list_filter = ("created_at",)
    search_fields = ("email", "subject")

    # Un message porte le nom et l'adresse de qui l'a écrit : l'équipe ne le réécrit ni ne l'invente.
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
