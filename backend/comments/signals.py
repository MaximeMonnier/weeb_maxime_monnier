"""À la suppression d'un commentaire, l'historique de l'administration perd son texte."""

from django.db.models.signals import post_delete

from config.historique_admin import effacer_l_historique_de_l_objet

from .models import Comment

post_delete.connect(effacer_l_historique_de_l_objet, sender=Comment)
