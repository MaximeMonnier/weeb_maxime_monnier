"""Courses entre un enregistrement de l'admin et un changement fait au même instant."""

from django.test import Client
from django.urls import reverse

from accounts.admin import CustomUserAdmin
from accounts.models import CustomUser
from articles.admin import ArticleAdmin
from articles.models import Article, Category
from articles.tests.outils import modifier_par_l_admin
from comments.admin import CommentAdmin
from comments.models import Comment
from comments.tests.outils import commenter
from config.outils_de_test import CourseTestCase, compte, superutilisateur

NOUVEAU_MOT_DE_PASSE = "NouveauSecret456"


class AdminSousVerrouTests(CourseTestCase):
    """L'admin suspendu avant d'enregistrer, la ligne changée pendant ce temps."""

    def setUp(self):
        self.membre = compte()
        self.admin = Client()
        self.admin.force_login(superutilisateur())

    def cocher_depuis_la_liste(self, modele, pk, **cases):
        """Le formulaire d'une liste modifiable, réduit à une ligne ; une case absente est décochée."""
        return self.admin.post(
            reverse(f"admin:{modele._meta.app_label}_{modele._meta.model_name}_changelist"),
            {
                "form-TOTAL_FORMS": "1",
                "form-INITIAL_FORMS": "1",
                "form-MIN_NUM_FORMS": "0",
                "form-MAX_NUM_FORMS": "1000",
                "form-0-id": str(pk),
                "_save": "",
                **{f"form-0-{nom}": valeur for nom, valeur in cases.items()},
            },
        )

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
            lambda: self.cocher_depuis_la_liste(CustomUser, self.membre.pk),
            changer, CustomUserAdmin, "save_model",
        )

        self.assertEqual(reponse.status_code, 302)
        self.membre.refresh_from_db()
        self.assertFalse(self.membre.is_active)
        self.assertTrue(self.membre.check_password(NOUVEAU_MOT_DE_PASSE))

    def test_un_commentaire_supprime_pendant_l_enregistrement_rend_404(self):
        commentaire = commenter(self.article(), self.membre)

        reponse, _ = self.course(
            lambda: self.cocher_depuis_la_liste(Comment, commentaire.pk, is_hidden="on"),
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

    def changer_le_mot_de_passe(self, client, identifiant):
        """Le formulaire « mot de passe » d'un compte, dans l'admin."""
        return client.post(
            reverse("admin:auth_user_password_change", args=[identifiant]),
            {
                "password1": NOUVEAU_MOT_DE_PASSE,
                "password2": NOUVEAU_MOT_DE_PASSE,
                "usable_password": "true",
            },
        )

    def test_un_compte_desactive_pendant_le_changement_de_mot_de_passe_le_reste(self):
        # Une session par fil : deux requêtes de front ne partagent pas leur client.
        autre = Client()
        autre.force_login(CustomUser.objects.get(is_superuser=True))

        changement, desactivation = self.course(
            lambda: self.changer_le_mot_de_passe(autre, self.membre.pk),
            lambda: self.cocher_depuis_la_liste(CustomUser, self.membre.pk),
            CustomUser, "set_password",
        )

        self.assertEqual(changement.status_code, 302)
        self.assertEqual(desactivation.status_code, 302)
        self.membre.refresh_from_db()
        self.assertFalse(self.membre.is_active)
        self.assertTrue(self.membre.check_password(NOUVEAU_MOT_DE_PASSE))

    def test_un_identifiant_illisible_rend_404(self):
        self.assertEqual(self.changer_le_mot_de_passe(self.admin, "abc").status_code, 404)
