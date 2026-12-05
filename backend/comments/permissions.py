from rest_framework import permissions


class PeutModerer(permissions.BasePermission):
    """Masquer un commentaire : l'auteur de l'article commenté et le personnel, personne d'autre."""

    def has_object_permission(self, request, view, obj):
        return request.user.is_staff or obj.article.est_ecrit_par(request.user)
