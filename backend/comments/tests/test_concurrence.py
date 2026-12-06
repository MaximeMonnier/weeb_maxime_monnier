from django.db.models.deletion import Collector
from django.test import Client
from django.urls import reverse

from accounts.models import CustomUser
from articles.models import Article
from config.outils_de_test import (
    CourseTestCase, compte, porteur, superutilisateur, supprimer_le_compte,
)

from ..models import Comment


class CommentaireConcurrentTests(CourseTestCase):
    """Sans la transaction de TestCase, qui cacherait l'oubli de celle de la vue."""

    def setUp(self):
        self.membre = compte()
        # Son propre article : sa suppression verrouille les deux lignes que prend aussi le commentaire.
        self.article = Article.objects.create(title="Article", content="Un contenu.", author=self.membre)

    def commenter(self):
        return Client().post(
            reverse("article-comments", args=[self.article.pk]),
            {"content": "Bel article."},
            content_type="application/json",
            headers=porteur(self.membre),
        )

    def test_un_commentaire_s_enregistre(self):
        self.assertEqual(self.commenter().status_code, 201)
        self.assertEqual(Comment.objects.count(), 1)

    def test_un_commentaire_pendant_la_suppression_du_compte_rend_401(self):
        # Tombe si l'article se verrouille avant le compte : les deux requêtes s'attendraient.
        suppression, commentaire = self.course(
            lambda: supprimer_le_compte(self.membre), self.commenter, CustomUser, "delete",
        )

        self.assertEqual(suppression.status_code, 204)
        self.assertEqual(commentaire.status_code, 401)

    def test_un_commentaire_pendant_la_suppression_par_l_admin_rend_401(self):
        # Tombe si l'admin supprime sans verrouiller le compte : le commentaire passerait dessous.
        admin = Client()
        admin.force_login(superutilisateur())

        suppression, commentaire = self.course(
            lambda: admin.post(
                reverse("admin:accounts_customuser_delete", args=[self.membre.pk]), {"post": "yes"},
            ),
            self.commenter, Collector, "delete",
        )

        self.assertEqual(suppression.status_code, 302)
        self.assertEqual(commentaire.status_code, 401)
        self.assertFalse(CustomUser.objects.filter(pk=self.membre.pk).exists())
