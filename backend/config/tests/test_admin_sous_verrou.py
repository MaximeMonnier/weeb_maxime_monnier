"""Courses entre un enregistrement de l'admin et un changement fait au même instant."""

from pathlib import Path

from django.apps import apps
from django.conf import settings
from django.contrib import admin
from django.test import Client, SimpleTestCase

from accounts.admin import CustomUserAdmin
from accounts.models import CustomUser
from articles.admin import ArticleAdmin
from articles.models import Article, Category
from articles.tests.outils import modifier_par_l_admin
from comments.admin import CommentAdmin
from comments.models import Comment
from comments.tests.outils import commenter
from config.admin_sous_verrou import EnregistrementSousVerrou
from config.outils_de_test import (
    CourseTestCase, changer_le_mot_de_passe_par_l_admin, compte, enregistrer_la_liste, superutilisateur,
)
from contact.admin import ContactAdmin

NOUVEAU_MOT_DE_PASSE = "NouveauSecret456"


class AdminsDuProjetTests(SimpleTestCase):
    def test_chaque_admin_qui_modifie_enregistre_sous_verrou(self):
        """ContactAdmin seul s'en passe : il ne modifie rien."""
        du_projet = {
            type(gestion) for modele, gestion in admin.site._registry.items()
            if Path(apps.get_app_config(modele._meta.app_label).path).parent == settings.BASE_DIR
        }
        # Premier parent : placé après ModelAdmin, son save_model ne serait jamais appelé.
        proteges = {classe for classe in du_projet if classe.__bases__[0] is EnregistrementSousVerrou}

        self.assertEqual(du_projet - proteges, {ContactAdmin})


class AdminSousVerrouTests(CourseTestCase):
    """L'admin suspendu avant d'enregistrer, la ligne changée pendant ce temps."""

    def setUp(self):
        self.membre = compte()
        self.admin = Client()
        self.admin.force_login(superutilisateur())

    def article(self, **champs):
        champs.setdefault("content", "Un contenu assez long.")
        return Article.objects.create(title="Article", author=self.membre, **champs)

    def enregistrer_l_article_pendant(self, article, changement, **saisie):
        """L'admin repasse l'article en brouillon ; `changement` survient avant son écriture."""
        reponse, _ = self.course(
            lambda: modifier_par_l_admin(self.admin, article, status=Article.Statut.BROUILLON, **saisie),
            changement, ArticleAdmin, "save_model",
        )
        self.assertEqual(reponse.status_code, 302)
        article.refresh_from_db()
        self.assertEqual(article.status, Article.Statut.BROUILLON)

    def test_un_mot_de_passe_change_pendant_l_enregistrement_reste(self):
        def changer():
            membre = CustomUser.objects.get(pk=self.membre.pk)
            membre.set_password(NOUVEAU_MOT_DE_PASSE)
            membre.save()

        reponse, _ = self.course(
            lambda: enregistrer_la_liste(self.admin, CustomUser, (self.membre.pk, {})),
            changer, CustomUserAdmin, "save_model",
        )

        self.assertEqual(reponse.status_code, 302)
        self.membre.refresh_from_db()
        self.assertFalse(self.membre.is_active)
        self.assertTrue(self.membre.check_password(NOUVEAU_MOT_DE_PASSE))

    def test_un_commentaire_supprime_pendant_l_enregistrement_rend_404(self):
        commentaire = commenter(self.article(), self.membre)

        reponse, _ = self.course(
            lambda: enregistrer_la_liste(self.admin, Comment, (commentaire.pk, {"is_hidden": "on"})),
            lambda: Comment.objects.filter(pk=commentaire.pk).delete(), CommentAdmin, "save_model",
        )

        self.assertEqual(reponse.status_code, 404)
        self.assertFalse(Comment.objects.exists())

    def test_une_categorie_changee_pendant_l_enregistrement_reste(self):
        avant = Category.objects.create(name="Avant", slug="avant")
        apres = Category.objects.create(name="Après", slug="apres")
        article = self.article()
        article.categories.add(avant)

        self.enregistrer_l_article_pendant(
            article, lambda: article.categories.set([apres]), categories=[avant.pk],
        )

        self.assertQuerySetEqual(article.categories.all(), [apres])

    def test_un_contenu_de_plusieurs_lignes_change_pendant_l_enregistrement_reste(self):
        article = self.article(content="Première ligne.\nSeconde ligne.")

        def reecrire():
            autre = Article.objects.get(pk=article.pk)
            autre.content = "Texte neuf.\nSur deux lignes."
            autre.save()

        # Le contenu inchangé, tel qu'un navigateur le renvoie.
        self.enregistrer_l_article_pendant(article, reecrire, content="Première ligne.\r\nSeconde ligne.")

        self.assertEqual(article.content, "Texte neuf.\nSur deux lignes.")

    def test_deux_administrateurs_qui_se_modifient_l_un_l_autre_ne_s_attendent_pas(self):
        # Tombe sous un verrou plus fort : l'historique de chacun pointe le compte que l'autre verrouille.
        premier = CustomUser.objects.get(is_superuser=True)
        second = compte("second@example.com", is_staff=True, is_superuser=True)
        client_du_second = Client()
        client_du_second.force_login(second)

        reponses = self.course(
            lambda: enregistrer_la_liste(self.admin, CustomUser, (second.pk, {})),
            lambda: enregistrer_la_liste(client_du_second, CustomUser, (premier.pk, {})),
            CustomUserAdmin, "log_change",
        )

        self.assertEqual([reponse.status_code for reponse in reponses], [302, 302])

    def test_un_compte_desactive_pendant_le_changement_de_mot_de_passe_le_reste(self):
        # Une session par fil : deux requêtes de front ne partagent pas leur client.
        autre = Client()
        autre.force_login(CustomUser.objects.get(is_superuser=True))

        changement, desactivation = self.course(
            lambda: changer_le_mot_de_passe_par_l_admin(autre, self.membre.pk, NOUVEAU_MOT_DE_PASSE),
            lambda: enregistrer_la_liste(self.admin, CustomUser, (self.membre.pk, {})),
            CustomUser, "set_password",
        )

        self.assertEqual(changement.status_code, 302)
        self.assertEqual(desactivation.status_code, 302)
        self.membre.refresh_from_db()
        self.assertFalse(self.membre.is_active)
        self.assertTrue(self.membre.check_password(NOUVEAU_MOT_DE_PASSE))

    def test_un_identifiant_illisible_rend_404(self):
        reponse = changer_le_mot_de_passe_par_l_admin(self.admin, "abc", NOUVEAU_MOT_DE_PASSE)

        self.assertEqual(reponse.status_code, 404)
