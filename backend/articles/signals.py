"""Signaux de l'article : verrou avant suppression, puis image du disque et historique de l'admin effacés avec lui."""

from django.db import transaction
from django.db.models.signals import post_delete, post_save, pre_delete, pre_save
from django.dispatch import receiver

from config.historique_admin import effacer_l_historique_de_l_objet

from .models import Article

post_delete.connect(effacer_l_historique_de_l_objet, sender=Article)


def effacer_apres_validation(storage, nom):
    """Efface le fichier une fois la transaction validée : annulée, elle garde l'article et son image."""
    # robust : un échec d'effacement est journalisé, sans 500 sur une écriture déjà validée.
    if nom:
        transaction.on_commit(lambda: storage.delete(nom), robust=True)


@receiver(pre_save, sender=Article)
def noter_la_couverture_en_base(sender, instance, **kwargs):
    """Retient l'image que l'article désigne encore en base, avant qu'il ne soit écrit."""
    instance._couverture_en_base = (
        Article.objects.filter(pk=instance.pk).values_list("cover", flat=True).first()
        if instance.pk else None
    )


# Après l'écriture et non avant : hors transaction, on_commit efface aussitôt, et un UPDATE
# en échec pointerait vers un fichier disparu.
@receiver(post_save, sender=Article)
def effacer_la_couverture_remplacee(sender, instance, **kwargs):
    """Remplacée ou retirée, l'ancienne image quitte le disque."""
    ancienne = getattr(instance, "_couverture_en_base", None)
    if ancienne != instance.cover.name:
        effacer_apres_validation(instance.cover.storage, ancienne)


# Signaux et non Article.delete() : la cascade d'une suppression de compte ne l'appelle pas.
@receiver(pre_delete, sender=Article)
def verrouiller_avant_suppression(sender, instance, **kwargs):
    """Verrouille l'article, puis efface ses commentaires, y compris ceux arrivés depuis la liste de Django."""
    # Sinon un commentaire écrit entre les deux effacements ferait lever sa clé étrangère en 500.
    couverture = (
        Article.objects.select_for_update().filter(pk=instance.pk).values_list("cover", flat=True).first()
    )
    # Relue sous verrou : remplacée depuis le chargement de l'article, la nouvelle image resterait sur le disque.
    if couverture is not None:
        instance.cover = couverture
    # Django a listé les commentaires avant ce verrou (le signal de leur modèle l'y oblige) :
    # un commentaire validé depuis resterait lié à l'article.
    instance.comments.all().delete()


@receiver(post_delete, sender=Article)
def effacer_la_couverture_supprimee(sender, instance, **kwargs):
    """Un article supprimé emporte son image."""
    effacer_apres_validation(instance.cover.storage, instance.cover.name)
