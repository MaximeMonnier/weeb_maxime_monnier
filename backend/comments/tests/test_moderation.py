from unittest.mock import patch

from django.test import TestCase
from django.urls import reverse

from articles.models import Article
from config.outils_de_test import compte, porteur

from ..models import Comment
from ..views import CommentModerationView
from .outils import commenter


class ModerationTests(TestCase):
    def setUp(self):
        self.auteur = compte("auteur@example.com")
        self.membre = compte("membre@example.com")
        self.article = Article.objects.create(title="Article", content="Un contenu.", author=self.auteur)
        self.commentaire = commenter(self.article, self.membre, "Bravo.")

    def basculer(self, user, is_hidden=True, corps=None):
        return self.client.patch(
            reverse("comment-detail", args=[self.commentaire.pk]),
            corps if corps is not None else {"is_hidden": is_hidden},
            content_type="application/json",
            headers=porteur(user),
        )

    def est_masque(self):
        self.commentaire.refresh_from_db()
        return self.commentaire.is_hidden

    def test_l_auteur_de_l_article_masque_puis_demasque(self):
        def nombre_liste():
            return self.client.get(reverse("article-comments", args=[self.article.pk])).json()["count"]

        masquage = self.basculer(self.auteur)

        self.assertEqual(masquage.status_code, 200)
        self.assertEqual(masquage.json(), {"id": self.commentaire.pk, "is_hidden": True})
        self.assertTrue(self.est_masque())
        self.assertEqual(nombre_liste(), 0)

        demasquage = self.basculer(self.auteur, is_hidden=False)

        self.assertEqual(demasquage.status_code, 200)
        self.assertFalse(self.est_masque())
        self.assertEqual(nombre_liste(), 1)

    def test_le_personnel_masque_le_commentaire_d_un_article_qu_il_n_a_pas_ecrit(self):
        self.assertEqual(self.basculer(compte("equipe@example.com", is_staff=True)).status_code, 200)
        self.assertTrue(self.est_masque())

    def test_sous_un_brouillon_seuls_son_auteur_et_le_personnel_moderent(self):
        """404 et non 403 pour un autre membre : le brouillon ne se devine pas."""
        Article.objects.filter(pk=self.article.pk).update(status=Article.Statut.BROUILLON)

        self.assertEqual(self.basculer(self.membre).status_code, 404)
        self.assertFalse(self.est_masque())
        self.assertEqual(self.basculer(self.auteur).status_code, 200)
        self.assertEqual(self.basculer(compte("equipe@example.com", is_staff=True)).status_code, 200)

    def test_un_commentaire_disparu_rend_404_sans_revenir(self):
        """Supprimé entre sa lecture et l'écriture : Django le réinsérerait."""
        perform_update = CommentModerationView.perform_update

        def apres_suppression(vue, serializer):
            Comment.objects.filter(pk=self.commentaire.pk).delete()
            perform_update(vue, serializer)

        with patch.object(CommentModerationView, "perform_update", apres_suppression):
            self.assertEqual(self.basculer(self.auteur).status_code, 404)

        self.assertFalse(Comment.objects.exists())

    def test_masquer_deux_fois_garde_la_date_du_premier_masquage(self):
        self.basculer(self.auteur)
        self.assertTrue(self.est_masque())
        date = self.commentaire.updated_at

        for corps in ({"is_hidden": True}, {}):
            with self.subTest(corps=corps):
                reponse = self.basculer(self.auteur, corps=corps)

                self.assertEqual(reponse.json(), {"id": self.commentaire.pk, "is_hidden": True})
                self.assertTrue(self.est_masque())
                self.assertEqual(self.commentaire.updated_at, date)

        self.basculer(self.auteur, is_hidden=False)
        self.assertFalse(self.est_masque())
        self.assertGreater(self.commentaire.updated_at, date)

    def test_un_content_envoye_est_ignore(self):
        reponse = self.basculer(self.auteur, corps={"is_hidden": True, "content": "Réécrit."})

        self.assertEqual(reponse.status_code, 200)
        self.assertNotIn("content", reponse.json())
        self.commentaire.refresh_from_db()
        self.assertEqual(self.commentaire.content, "Bravo.")
