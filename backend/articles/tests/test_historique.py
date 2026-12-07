from django.test import TestCase
from django.urls import reverse

from config.outils_de_test import compte, jouer_la_migration, noter, superutilisateur, textes_de_l_historique

from ..models import Article

MIGRATION = "articles.migrations.0010_historique_des_articles_supprimes"
FONCTION = "effacer_l_historique_des_articles_supprimes"
TITRE = "Un titre qui parle de son auteur"


class HistoriqueDesArticlesSupprimesTests(TestCase):
    """Le titre d'un article supprimé ne reste pas dans l'historique de l'administration."""

    def setUp(self):
        self.admin = superutilisateur()
        self.article = Article.objects.create(title=TITRE, content="Un contenu.", author=compte())
        noter(self.admin, Article, self.article.pk, TITRE)
        self.assertEqual(textes_de_l_historique(), {TITRE})

    def test_historique_efface_a_la_suppression_par_l_admin(self):
        self.client.force_login(self.admin)

        reponse = self.client.post(
            reverse("admin:articles_article_delete", args=[self.article.pk]), {"post": "yes"},
        )

        self.assertEqual(reponse.status_code, 302)
        self.assertFalse(Article.objects.exists())
        # L'admin note aussi sa propre suppression : le signal l'efface avec les autres lignes.
        self.assertEqual(textes_de_l_historique(), set())

    def test_historique_des_articles_deja_supprimes_efface_par_la_migration(self):
        # Une ligne d'avant le signal : son article n'existe plus.
        noter(self.admin, Article, 987654, "Un ancien titre")

        jouer_la_migration(MIGRATION, FONCTION)

        self.assertEqual(textes_de_l_historique(), {TITRE})
