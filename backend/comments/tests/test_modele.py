from django.core.exceptions import ValidationError
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.urls import reverse

from articles.models import Article
from config.outils_de_test import compte, superutilisateur

from ..models import LONGUEUR_COMMENTAIRE_MAX, LONGUEUR_COMMENTAIRE_MIN, Comment


class CommentaireTests(TestCase):
    def setUp(self):
        self.auteur = compte()
        self.article = Article.objects.create(title="Article", content="Un contenu.", author=self.auteur)

    def commenter(self, content="Merci !", **champs):
        champs.setdefault("article", self.article)
        champs.setdefault("author", self.auteur)
        return Comment.objects.create(content=content, **champs)


class LongueurTests(CommentaireTests):
    """Les bornes vivent au modèle : full_clean les applique, l'admin comme le serializer."""

    def valider(self, content):
        Comment(article=self.article, author=self.auteur, content=content).full_clean()

    def test_un_texte_trop_court_est_refuse(self):
        with self.assertRaises(ValidationError) as refus:
            self.valider("a" * (LONGUEUR_COMMENTAIRE_MIN - 1))

        self.assertIn("content", refus.exception.message_dict)

    def test_un_texte_au_minimum_est_accepte(self):
        self.valider("a" * LONGUEUR_COMMENTAIRE_MIN)

    def test_un_texte_trop_long_est_refuse(self):
        with self.assertRaises(ValidationError) as refus:
            self.valider("a" * (LONGUEUR_COMMENTAIRE_MAX + 1))

        self.assertIn("content", refus.exception.message_dict)


class SuppressionEnCascadeTests(CommentaireTests):
    def test_supprimer_l_article_emporte_ses_commentaires(self):
        self.commenter()

        self.article.delete()

        self.assertFalse(Comment.objects.exists())

    def test_supprimer_le_compte_emporte_ses_commentaires(self):
        lecteur = compte(email="lecteur@example.com")
        self.commenter(author=lecteur)
        garde = self.commenter()

        lecteur.delete()

        self.assertQuerySetEqual(Comment.objects.all(), [garde])


class AdminTests(CommentaireTests):
    def setUp(self):
        super().setUp()
        # force_login : l'admin n'ouvre ses pages qu'à une session, l'API qu'au JWT.
        self.client.force_login(superutilisateur())
        self.url = reverse("admin:comments_comment_changelist")

    def test_un_commentaire_se_masque_depuis_la_liste(self):
        commentaire = self.commenter()

        response = self.client.post(
            self.url,
            {
                "form-TOTAL_FORMS": "1",
                "form-INITIAL_FORMS": "1",
                "form-MIN_NUM_FORMS": "0",
                "form-MAX_NUM_FORMS": "1000",
                "form-0-id": str(commentaire.pk),
                "form-0-is_hidden": "on",
                "_save": "",
            },
        )

        self.assertEqual(response.status_code, 302)
        commentaire.refresh_from_db()
        self.assertTrue(commentaire.is_hidden)

    def test_l_admin_ne_reecrit_ni_texte_ni_auteur(self):
        commentaire = self.commenter("Bravo.")

        response = self.client.post(
            reverse("admin:comments_comment_change", args=[commentaire.pk]),
            {"content": "Réécrit.", "is_hidden": "on"},
        )

        self.assertEqual(response.status_code, 302)
        commentaire.refresh_from_db()
        self.assertEqual(commentaire.content, "Bravo.")
        self.assertTrue(commentaire.is_hidden)

    def test_l_admin_ne_cree_pas_de_commentaire(self):
        response = self.client.get(reverse("admin:comments_comment_add"))

        self.assertEqual(response.status_code, 403)

    def test_la_liste_coute_autant_a_30_commentaires_qu_a_3(self):
        def ajouter(nombre):
            Comment.objects.bulk_create(
                [Comment(article=self.article, author=self.auteur, content="Merci !") for _ in range(nombre)]
            )

        ajouter(3)
        with CaptureQueriesContext(connection) as requetes:
            self.assertEqual(self.client.get(self.url).status_code, 200)
        reference = len(requetes)

        ajouter(27)

        with self.assertNumQueries(reference):
            self.assertEqual(self.client.get(self.url).status_code, 200)
