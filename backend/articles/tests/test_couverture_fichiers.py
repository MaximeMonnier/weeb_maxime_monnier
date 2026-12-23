from unittest.mock import patch

from django.core.files.storage import FileSystemStorage
from django.db import transaction
from django.test import TestCase
from django.urls import reverse

from config.outils_de_test import compte, porteur, supprimer_le_compte

from ..models import Article
from .outils import patch_multipart, photo


class ArticleImageOrphelineTests(TestCase):
    """Une image qu'aucun article ne désigne plus quitte le disque, une fois l'écriture validée."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")
        self.article = Article.objects.create(
            title="Illustré", content="Texte", author=self.auteur, cover=photo(),
        )
        self.image = self.article.cover.name

    def image_restee(self):
        return self.article.cover.storage.exists(self.image)

    def test_l_image_remplacee_est_effacee(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = patch_multipart(self.client, self.article, self.auteur, {"cover": photo()})

        self.assertEqual(response.status_code, 200)
        self.assertFalse(self.image_restee())
        self.article.refresh_from_db()
        self.assertTrue(self.article.cover.storage.exists(self.article.cover.name))

    def test_l_image_retiree_est_effacee(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = patch_multipart(self.client, self.article, self.auteur, {"cover": ""})

        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()["cover"])
        self.article.refresh_from_db()
        self.assertFalse(self.article.cover)
        self.assertFalse(self.image_restee())

    def test_l_image_d_un_article_supprime_est_effacee(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.delete(
                reverse("article-detail", args=[self.article.pk]), headers=porteur(self.auteur),
            )

        self.assertEqual(response.status_code, 204)
        self.assertFalse(self.image_restee())

    def test_un_compte_supprime_emporte_les_images_de_ses_articles(self):
        autre = Article.objects.create(
            title="Second", content="Texte", author=self.auteur, cover=photo(),
        ).cover.name

        with self.captureOnCommitCallbacks(execute=True):
            response = supprimer_le_compte(self.auteur)

        self.assertEqual(response.status_code, 204)
        self.assertFalse(self.image_restee())
        self.assertFalse(self.article.cover.storage.exists(autre))

    def test_une_suppression_annulee_garde_l_image(self):
        pk = self.article.pk
        with (
            self.captureOnCommitCallbacks(execute=True),
            self.assertRaises(RuntimeError),
            transaction.atomic(),
        ):
            self.article.delete()
            raise RuntimeError

        self.assertTrue(Article.objects.filter(pk=pk).exists())
        self.assertTrue(self.image_restee())

    def test_un_effacement_rate_ne_fait_pas_echouer_la_suppression(self):
        """L'article est déjà supprimé en base : un 500 annoncerait un échec qui n'a pas eu lieu."""
        with (
            patch.object(FileSystemStorage, "delete", side_effect=PermissionError),
            self.assertLogs("django", "ERROR"),
            self.captureOnCommitCallbacks(execute=True),
        ):
            response = self.client.delete(
                reverse("article-detail", args=[self.article.pk]), headers=porteur(self.auteur),
            )

        self.assertEqual(response.status_code, 204)
        self.assertFalse(Article.objects.exists())
