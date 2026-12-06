from django.test import Client
from django.urls import reverse

from accounts.models import CustomUser
from config.outils_de_test import MOT_DE_PASSE, CourseTestCase, compte, porteur

from ..models import Article


class ArticleConcurrentTests(CourseTestCase):
    """Publier pendant la suppression de son compte."""

    def test_un_article_pendant_la_suppression_du_compte_rend_401(self):
        # Tombe sans le verrou du compte : l'insertion lèverait sa clé étrangère en 500.
        entetes = porteur(compte())

        suppression, creation = self.course(
            lambda: Client().delete(
                reverse("account-delete"), {"password": MOT_DE_PASSE},
                content_type="application/json", headers=entetes,
            ),
            lambda: Client().post(
                reverse("article-list"), {"title": "Neuf", "content": "Contenu d'essai."},
                content_type="application/json", headers=entetes,
            ),
            CustomUser, "delete",
        )

        self.assertEqual(suppression.status_code, 204)
        self.assertEqual(creation.status_code, 401)
        self.assertFalse(Article.objects.exists())
