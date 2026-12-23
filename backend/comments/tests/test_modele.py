from datetime import datetime

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from django.utils import timezone
from django.utils.formats import localize

from articles.models import Article
from config.outils_de_test import compte, enregistrer_la_liste, superutilisateur

from ..models import Comment
from .outils import commenter


class CommentaireTests(TestCase):
    def setUp(self):
        self.auteur = compte()
        self.article = Article.objects.create(title="Article", content="Un contenu.", author=self.auteur)


class SuppressionEnCascadeTests(CommentaireTests):
    def test_supprimer_l_article_emporte_ses_commentaires(self):
        commenter(self.article, self.auteur)

        self.article.delete()

        self.assertFalse(Comment.objects.exists())

    def test_supprimer_le_compte_emporte_ses_commentaires(self):
        lecteur = compte(email="lecteur@example.com")
        commenter(self.article, lecteur)
        garde = commenter(self.article, self.auteur)

        lecteur.delete()

        self.assertQuerySetEqual(Comment.objects.all(), [garde])


class AdminTests(CommentaireTests):
    def setUp(self):
        super().setUp()
        # force_login : l'admin n'ouvre ses pages qu'à une session, l'API qu'au JWT.
        self.client.force_login(superutilisateur())
        self.url = reverse("admin:comments_comment_changelist")

    def test_un_commentaire_se_masque_depuis_la_liste(self):
        commentaire = commenter(self.article, self.auteur)

        response = enregistrer_la_liste(self.client, Comment, (commentaire.pk, {"is_hidden": "on"}))

        self.assertEqual(response.status_code, 302)
        commentaire.refresh_from_db()
        self.assertTrue(commentaire.is_hidden)

    def test_l_admin_ne_reecrit_ni_texte_ni_auteur(self):
        commentaire = commenter(self.article, self.auteur, "Bravo.")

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

    def test_une_fiche_enregistree_sans_changement_garde_la_date(self):
        commentaire = commenter(self.article, self.auteur)

        response = self.client.post(reverse("admin:comments_comment_change", args=[commentaire.pk]), {})

        self.assertEqual(response.status_code, 302)
        avant = commentaire.updated_at
        commentaire.refresh_from_db()
        self.assertEqual(commentaire.updated_at, avant)

    def test_la_liste_montre_la_date_du_dernier_masquage_sans_lire_l_article_entier(self):
        commentaire = commenter(self.article, self.auteur)
        masquage = datetime(2026, 3, 14, 12, tzinfo=timezone.get_current_timezone())
        # update() : save() remplacerait la date par celle du moment.
        Comment.objects.filter(pk=commentaire.pk).update(is_hidden=True, updated_at=masquage)

        with CaptureQueriesContext(connection) as requetes:
            response = self.client.get(self.url)

        self.assertContains(response, localize(masquage))
        lues = " ".join(requete["sql"] for requete in requetes)
        for colonne in ("content", "texte"):
            self.assertNotIn(f'"articles_article"."{colonne}"', lues)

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
