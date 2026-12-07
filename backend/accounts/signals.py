"""À la suppression d'un compte, l'historique de l'administration perd les emails qui ne sont plus à personne."""

from django.contrib.admin.models import LogEntry
from django.db.models.signals import post_delete
from django.dispatch import receiver

from .models import CustomUser


# Signal et non CustomUser.delete() : la suppression par l'admin, en groupe ou en cascade ne l'appelle pas.
@receiver(post_delete, sender=CustomUser)
def effacer_l_historique_du_compte(sender, instance, **kwargs):
    """Efface les lignes du compte, et celles des jetons révoqués dont l'email n'est plus celui d'un compte."""
    LogEntry.objects.filter(
        content_type__app_label="accounts", content_type__model="customuser",
        object_id=str(instance.pk),
    ).delete()

    # Comparer aux comptes restants, pas à instance.email : l'admin a pu changer l'adresse depuis.
    # Une ancienne adresse d'un compte gardé part donc aussi : rien dans la ligne ne dit à qui elle était.
    jetons = LogEntry.objects.filter(
        content_type__app_label="token_blacklist", content_type__model="blacklistedtoken",
    )
    emails = {pk: texte.rsplit(" ", 1)[-1].lower() for pk, texte in jetons.values_list("pk", "object_repr")}
    restants = set(
        CustomUser.objects.filter(email__in=set(emails.values())).values_list("email", flat=True)
    )
    LogEntry.objects.filter(
        pk__in=[pk for pk, email in emails.items() if email not in restants]
    ).delete()
