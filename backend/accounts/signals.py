"""À la suppression d'un compte, l'historique de l'administration perd les emails qui ne sont plus à personne."""

from django.contrib.admin.models import LogEntry
from django.db.models.signals import post_delete
from django.dispatch import receiver

from config.historique_admin import effacer_l_historique_de_l_objet

from .models import CustomUser

post_delete.connect(effacer_l_historique_de_l_objet, sender=CustomUser)


@receiver(post_delete, sender=CustomUser)
def effacer_l_historique_des_jetons_orphelins(sender, instance, **kwargs):
    """Efface les lignes des jetons révoqués dont l'email n'est plus celui d'un compte."""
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
