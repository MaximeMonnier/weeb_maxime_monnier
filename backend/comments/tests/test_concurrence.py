from django.db.models.deletion import Collector
from django.db.models.sql.subqueries import DeleteQuery
from django.test import Client
from django.urls import reverse

from accounts.models import CustomUser
from articles.models import Article
from config.outils_de_test import (
    CourseTestCase, compte, porteur, superutilisateur, supprimer_le_compte,
)

from ..models import Comment
from ..views import CommentModerationView
from .outils import commenter


class CommentaireConcurrentTests(CourseTestCase):
    """Sans la transaction de TestCase, qui cacherait l'oubli de celle de la vue."""

    def setUp(self):
        self.membre = compte()
        # Son propre article : sa suppression verrouille les deux lignes que prend aussi le commentaire.
        self.article = Article.objects.create(title="Article", content="Un contenu.", author=self.membre)

    def commenter(self, membre=None):
        return Client().post(
            reverse("article-comments", args=[self.article.pk]),
            {"content": "Bel article."},
            content_type="application/json",
            headers=porteur(membre or self.membre),
        )

    def commenter_pendant(self, supprimer, cible=DeleteQuery, methode="delete_batch", statut=404):
        """Un autre membre commente pendant la pause ; par défaut, commentaires effacés et article pas encore."""
        lecteur = compte("lecteur@example.com")

        suppression, commentaire = self.course(
            supprimer, lambda: self.commenter(lecteur), cible, methode,
        )

        self.assertEqual(suppression.status_code, 204)
        self.assertEqual(commentaire.status_code, statut)
        self.assertFalse(Article.objects.exists())
        self.assertFalse(Comment.objects.exists())

    def commenter_apres_la_liste_chargee(self, supprimer):
        """Le commentaire arrive après que Django a listé ceux à effacer, avant le verrou de l'article."""
        self.commenter_pendant(supprimer, Collector, "delete", statut=201)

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

    def test_un_commentaire_pendant_la_suppression_de_l_article_rend_404(self):
        self.commenter_pendant(lambda: Client().delete(
            reverse("article-detail", args=[self.article.pk]), headers=porteur(self.membre),
        ))

    def test_un_commentaire_pendant_la_suppression_du_compte_de_l_auteur_rend_404(self):
        # Tombe si le verrou quitte le signal pour la vue des articles : la cascade du compte n'y passe pas.
        self.commenter_pendant(lambda: supprimer_le_compte(self.membre))

    def test_un_commentaire_apres_la_liste_chargee_suit_la_suppression_de_l_article(self):
        """Tombe si le verrou ne ré-efface pas les commentaires : Django n'a effacé que ceux de sa liste."""
        self.commenter_apres_la_liste_chargee(lambda: Client().delete(
            reverse("article-detail", args=[self.article.pk]), headers=porteur(self.membre),
        ))

    def test_un_commentaire_apres_la_liste_chargee_suit_la_suppression_du_compte_de_l_auteur(self):
        self.commenter_apres_la_liste_chargee(lambda: supprimer_le_compte(self.membre))


class ModerationConcurrenteTests(CourseTestCase):
    """Une modération écrit le commentaire et juge le membre tels qu'ils sont au moment d'écrire."""

    def setUp(self):
        self.auteur = compte()
        article = Article.objects.create(title="Article", content="Un contenu.", author=self.auteur)
        self.commentaire = commenter(article, self.auteur)

    def moderer_pendant(self, changement, corps, membre=None, pause=(CommentModerationView, "perform_update")):
        """Suspend un PATCH, de l'auteur par défaut, le temps de `changement` ; par défaut, avant la relecture."""
        def moderer():
            return Client().patch(
                reverse("comment-detail", args=[self.commentaire.pk]), corps,
                content_type="application/json", headers=porteur(membre or self.auteur),
            )

        reponse, _ = self.course(moderer, changement, *pause)
        self.commentaire.refresh_from_db()
        return reponse.status_code

    def test_un_patch_vide_garde_un_masquage_simultane(self):
        statut = self.moderer_pendant(
            lambda: Comment.objects.filter(pk=self.commentaire.pk).update(is_hidden=True), {},
        )

        self.assertEqual(statut, 200)
        self.assertTrue(self.commentaire.is_hidden)

    def test_un_masquage_apres_la_relecture_attend_l_enregistrement(self):
        # Tombe sans le verrou du commentaire : save() le démasquerait.
        statut = self.moderer_pendant(
            lambda: Comment.objects.filter(pk=self.commentaire.pk).update(is_hidden=True), {},
            pause=(Comment, "save"),
        )

        self.assertEqual(statut, 200)
        self.assertTrue(self.commentaire.is_hidden)

    def test_un_membre_desactive_a_l_instant_ne_masque_plus(self):
        statut = self.moderer_pendant(
            lambda: CustomUser.objects.filter(pk=self.auteur.pk).update(is_active=False),
            {"is_hidden": True},
        )

        self.assertEqual(statut, 401)
        self.assertFalse(self.commentaire.is_hidden)

    def test_le_personnel_destitue_pendant_son_patch_recoit_403(self):
        personnel = compte("equipe@example.com", is_staff=True)

        statut = self.moderer_pendant(
            lambda: CustomUser.objects.filter(pk=personnel.pk).update(is_staff=False),
            {"is_hidden": True}, personnel,
        )

        self.assertEqual(statut, 403)
        self.assertFalse(self.commentaire.is_hidden)
