from django.test import TestCase
from django.urls import reverse

from accounts.models import CustomUser
from articles.models import Article
from config.outils_de_test import MOT_DE_PASSE, compte, porteur

from ..models import Comment


class ModerationTests(TestCase):
    def setUp(self):
        self.auteur = compte("auteur@example.com")
        self.membre = compte("membre@example.com")
        self.article = Article.objects.create(title="Article", content="Un contenu.", author=self.auteur)
        self.commentaire = Comment.objects.create(article=self.article, author=self.membre, content="Bravo.")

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
        masquage = self.basculer(self.auteur)

        self.assertEqual(masquage.status_code, 200)
        self.assertEqual(masquage.json(), {"id": self.commentaire.pk, "is_hidden": True})
        self.assertTrue(self.est_masque())

        demasquage = self.basculer(self.auteur, is_hidden=False)

        self.assertEqual(demasquage.status_code, 200)
        self.assertFalse(self.est_masque())

    def test_le_personnel_masque_le_commentaire_d_un_article_qu_il_n_a_pas_ecrit(self):
        equipe = CustomUser.objects.create_user(
            email="equipe@example.com", password=MOT_DE_PASSE, first_name="E", last_name="Quipe", is_staff=True,
        )

        self.assertEqual(self.basculer(equipe).status_code, 200)
        self.assertTrue(self.est_masque())

    def test_un_autre_membre_recoit_403(self):
        curieux = compte("curieux@example.com")

        self.assertEqual(self.basculer(curieux).status_code, 403)
        self.assertFalse(self.est_masque())

    def test_un_commentaire_sous_le_brouillon_d_un_autre_rend_404(self):
        Article.objects.filter(pk=self.article.pk).update(status=Article.Statut.BROUILLON)

        self.assertEqual(self.basculer(self.membre).status_code, 404)
        self.assertFalse(self.est_masque())

    def test_un_content_envoye_est_ignore(self):
        reponse = self.basculer(self.auteur, corps={"is_hidden": True, "content": "Réécrit."})

        self.assertEqual(reponse.status_code, 200)
        self.assertNotIn("content", reponse.json())
        self.commentaire.refresh_from_db()
        self.assertEqual(self.commentaire.content, "Bravo.")

    def test_un_commentaire_masque_disparait_de_la_liste_de_l_article(self):
        self.basculer(self.auteur)

        liste = self.client.get(reverse("article-comments", args=[self.article.pk]))

        self.assertEqual(liste.json()["count"], 0)
