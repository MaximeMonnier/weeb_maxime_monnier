"""Un objet supprimé emporte ses lignes de l'historique de l'administration : elles gardent son texte."""

from django.contrib.admin.models import LogEntry


# Signal et non Model.delete() : la suppression par l'admin, en groupe ou en cascade ne l'appelle pas.
# Se branche par post_delete.connect(effacer_l_historique_de_l_objet, sender=Modele).
def effacer_l_historique_de_l_objet(sender, instance, **kwargs):
    """Efface les lignes d'historique de l'objet supprimé."""
    LogEntry.objects.filter(
        content_type__app_label=sender._meta.app_label, content_type__model=sender._meta.model_name,
        object_id=str(instance.pk),
    ).delete()
