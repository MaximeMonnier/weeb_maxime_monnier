from django.test import TestCase
from django.urls import reverse

from articles.models import Article
from config.outils_de_test import compte, jouer_la_migration, noter, superutilisateur, textes_de_l_historique

from ..models import Comment

MIGRATION = "comments.migrations.0002_historique_des_commentaires_supprimes"
FONCTION = "effacer_l_historique_des_commentaires_supprimes"
TEXTE = "Un avis que son auteur garde pour lui."


class HistoriqueDesCommentairesSupprimesTests(TestCase):
    """Le début d'un commentaire supprimé ne reste pas dans l'historique de l'administration."""

    def setUp(self):
        self.admin = superutilisateur()
        self.auteur = compte("auteur@example.com")
        self.article = Article.objects.create(title="Article", content="Un contenu.", author=compte("a@example.com"))
        self.commentaire = Comment.objects.create(article=self.article, author=self.auteur, content=TEXTE)

    def masquer_par_l_admin(self):
        """La case « masqué » de la liste : l'admin note le commentaire dans l'historique."""
        self.client.force_login(self.admin)
        reponse = self.client.post(
            reverse("admin:comments_comment_changelist"),
            {
                "form-TOTAL_FORMS": 1, "form-INITIAL_FORMS": 1,
                "form-0-id": self.commentaire.pk, "form-0-is_hidden": "on", "_save": "Enregistrer",
            },
        )
        self.assertEqual(reponse.status_code, 302)
        self.assertIn(TEXTE, textes_de_l_historique())

    def test_historique_efface_a_la_suppression_par_l_admin(self):
        self.masquer_par_l_admin()

        reponse = self.client.post(
            reverse("admin:comments_comment_delete", args=[self.commentaire.pk]), {"post": "yes"},
        )

        self.assertEqual(reponse.status_code, 302)
        self.assertFalse(Comment.objects.exists())
        self.assertEqual(textes_de_l_historique(), set())

    def test_historique_efface_avec_le_compte_de_l_auteur(self):
        """La cascade ne passe pas par Comment.delete() : seul le signal l'atteint."""
        noter(self.admin, Comment, self.commentaire.pk, TEXTE)
        self.assertIn(TEXTE, textes_de_l_historique())

        self.auteur.delete()

        self.assertFalse(Comment.objects.exists())
        self.assertEqual(textes_de_l_historique(), set())

    def test_historique_des_commentaires_deja_supprimes_efface_par_la_migration(self):
        noter(self.admin, Comment, self.commentaire.pk, TEXTE)
        # Une ligne d'avant le signal : son commentaire n'existe plus.
        noter(self.admin, Comment, 987654, "Un ancien avis.")
        self.assertEqual(textes_de_l_historique(), {TEXTE, "Un ancien avis."})

        jouer_la_migration(MIGRATION, FONCTION)

        self.assertEqual(textes_de_l_historique(), {TEXTE})
