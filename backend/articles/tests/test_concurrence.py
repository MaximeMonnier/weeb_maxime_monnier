from django.db.models.deletion import Collector
from django.test import Client
from django.urls import reverse

from accounts.models import CustomUser
from config.outils_de_test import CourseTestCase, compte, porteur, supprimer_le_compte

from ..models import Article
from .outils import fichiers_de_couverture, patch_multipart, photo


class ArticleConcurrentTests(CourseTestCase):
    """Écrire un article pendant la suppression de son compte : 401, et rien ne reste."""

    def setUp(self):
        self.membre = compte()
        self.entetes = porteur(self.membre)

    def pendant_la_suppression(self, ecrire):
        suppression, ecriture = self.course(
            lambda: supprimer_le_compte(self.membre), ecrire, CustomUser, "delete",
        )

        self.assertEqual(suppression.status_code, 204)
        self.assertEqual(ecriture.status_code, 401)
        self.assertFalse(Article.objects.exists())

    def test_une_creation_est_refusee(self):
        # Tombe sans le verrou du compte : l'insertion lèverait sa clé étrangère en 500.
        self.pendant_la_suppression(lambda: Client().post(
            reverse("article-list"), {"title": "Neuf", "content": "Contenu d'essai."},
            content_type="application/json", headers=self.entetes,
        ))

    def test_une_modification_est_refusee(self):
        article = Article.objects.create(title="Article", content="Un contenu.", author=self.membre)

        self.pendant_la_suppression(lambda: Client().patch(
            reverse("article-detail", args=[article.pk]), {"title": "Retitré"},
            content_type="application/json", headers=self.entetes,
        ))


class CouvertureConcurrenteTests(CourseTestCase):
    """Remplacer l'image d'un article en cours de suppression ne laisse aucun fichier."""

    def test_l_image_remplacee_pendant_la_suppression_est_effacee(self):
        auteur = compte()
        # MEDIA_ROOT sert à toute la suite : seuls comptent les fichiers de ce test.
        fichiers = fichiers_de_couverture()
        article = Article.objects.create(
            title="Illustré", content="Contenu d'essai.", author=auteur, cover=photo(),
        )

        suppression, remplacement = self.course(
            lambda: Client().delete(reverse("article-detail", args=[article.pk]), headers=porteur(auteur)),
            lambda: patch_multipart(Client(), article, auteur, {"cover": photo()}),
            Collector, "delete",
        )

        self.assertEqual(remplacement.status_code, 200)
        self.assertEqual(suppression.status_code, 204)
        self.assertEqual(fichiers_de_couverture(), fichiers)
