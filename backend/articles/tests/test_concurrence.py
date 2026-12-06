from django.test import Client
from django.urls import reverse

from accounts.models import CustomUser
from config.outils_de_test import CourseTestCase, compte, porteur, supprimer_le_compte

from ..models import Article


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
