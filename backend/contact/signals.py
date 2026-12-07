"""À la suppression d'un message de contact, l'historique de l'administration perd son sujet."""

from django.db.models.signals import post_delete

from config.historique_admin import effacer_l_historique_de_l_objet

from .models import Contact

post_delete.connect(effacer_l_historique_de_l_objet, sender=Contact)
