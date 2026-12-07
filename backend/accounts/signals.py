"""Un compte supprimé emporte de l'historique de l'administration les lignes qui portent son email."""

from django.contrib.admin.models import LogEntry
from django.db.models import Q
from django.db.models.signals import post_delete
from django.dispatch import receiver

from .models import CustomUser


# Signal et non CustomUser.delete() : la suppression par l'admin, en groupe ou en cascade ne l'appelle pas.
@receiver(post_delete, sender=CustomUser)
def effacer_l_historique_du_compte(sender, instance, **kwargs):
    """Efface les lignes du compte, et celles de ses jetons révoqués, dont le texte finit par son email."""
    # L'espace avant l'email : sans elle, supprimer jean@x.fr effacerait aussi les lignes de mjean@x.fr.
    LogEntry.objects.filter(
        Q(
            content_type__app_label="accounts", content_type__model="customuser",
            object_id=str(instance.pk),
        )
        | Q(
            content_type__app_label="token_blacklist", content_type__model="blacklistedtoken",
            object_repr__endswith=f" {instance.email}",
        )
    ).delete()
