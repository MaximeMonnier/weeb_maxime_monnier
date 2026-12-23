from django.db import IntegrityError
from django.db.models.deletion import Collector
from django.test import Client
from django.urls import reverse

from accounts.models import CustomUser
from config.outils_de_test import (
    CourseTestCase, compte, porteur, superutilisateur, supprimer_le_compte,
)

from .. import serializers
from ..models import Article, Category
from ..views import ArticleViewSet
from .outils import creer_en_json, fichiers_de_couverture, modifier_en_json, patch_multipart, photo


class ArticleConcurrentTests(CourseTestCase):
    """Écrire un article pendant la suppression de son compte : 401, et rien ne reste."""

    def setUp(self):
        self.membre = compte()

    def pendant_la_suppression(self, ecrire):
        suppression, ecriture = self.course(
            lambda: supprimer_le_compte(self.membre), ecrire, CustomUser, "delete",
        )

        self.assertEqual(suppression.status_code, 204)
        self.assertEqual(ecriture.status_code, 401)
        self.assertFalse(Article.objects.exists())

    def test_une_creation_est_refusee(self):
        # Tombe sans le verrou du compte : l'insertion lèverait sa clé étrangère en 500.
        self.pendant_la_suppression(lambda: creer_en_json(Client(), self.membre))

    def test_une_modification_est_refusee(self):
        article = Article.objects.create(title="Article", content="Un contenu.", author=self.membre)

        self.pendant_la_suppression(
            lambda: modifier_en_json(Client(), article, self.membre, {"title": "Retitré"}),
        )


class CouvertureConcurrenteTests(CourseTestCase):
    """Remplacer l'image d'un article en cours de suppression ne laisse aucun fichier."""

    def test_l_image_remplacee_pendant_la_suppression_est_effacee(self):
        auteur = compte()
        # MEDIA_ROOT sert à toute la suite : seuls comptent les fichiers de ce test.
        fichiers = fichiers_de_couverture()
        article = Article.objects.create(
            title="Illustré", content="Contenu d'essai.", author=auteur, cover=photo(),
        )

        # Par l'admin, qui ne verrouille pas avant : l'API ferait attendre le remplacement.
        admin = Client()
        admin.force_login(superutilisateur())

        suppression, remplacement = self.course(
            lambda: admin.post(reverse("admin:articles_article_delete", args=[article.pk]), {"post": "yes"}),
            lambda: patch_multipart(Client(), article, auteur, {"cover": photo()}),
            Collector, "delete",
        )

        self.assertEqual(remplacement.status_code, 200)
        self.assertEqual(suppression.status_code, 302)
        self.assertEqual(fichiers_de_couverture(), fichiers)


class SuppressionCroiseeTests(CourseTestCase):
    """Une suppression juge le membre et l'article tels qu'ils sont au moment d'effacer."""

    def setUp(self):
        self.auteur = compte()
        self.article = Article.objects.create(title="Article", content="Un contenu.", author=self.auteur)

    def supprimer(self):
        return Client().delete(
            reverse("article-detail", args=[self.article.pk]), headers=porteur(self.auteur),
        )

    def supprimer_pendant(self, changement, pause=(ArticleViewSet, "perform_destroy")):
        """Suspend la suppression le temps de `changement`, par défaut avant la relecture ; rend les deux réponses."""
        return self.course(self.supprimer, changement, *pause)

    def test_un_membre_desactive_a_l_instant_ne_supprime_plus(self):
        reponse, _ = self.supprimer_pendant(
            lambda: CustomUser.objects.filter(pk=self.auteur.pk).update(is_active=False),
        )

        self.assertEqual(reponse.status_code, 401)
        self.assertTrue(Article.objects.exists())

    def test_l_auteur_remplace_a_l_instant_recoit_403(self):
        autre = compte("autre@example.com")

        reponse, _ = self.supprimer_pendant(
            lambda: Article.objects.filter(pk=self.article.pk).update(author=autre),
        )

        self.assertEqual(reponse.status_code, 403)
        self.assertTrue(Article.objects.exists())

    def test_un_auteur_remplace_apres_la_relecture_attend_la_suppression(self):
        # Tombe sans le verrou de l'article : l'article déjà confié à un autre serait effacé.
        autre = compte("autre@example.com")

        reponse, remplaces = self.supprimer_pendant(
            lambda: Article.objects.filter(pk=self.article.pk).update(author=autre),
            pause=(Collector, "delete"),
        )

        self.assertEqual(reponse.status_code, 204)
        self.assertEqual(remplaces, 0)

    def test_deux_suppressions_de_front_n_en_reussissent_qu_une(self):
        reponses = self.supprimer_pendant(self.supprimer)

        self.assertEqual(sorted(reponse.status_code for reponse in reponses), [204, 404])


class ModificationsCroiseesTests(CourseTestCase):
    """Deux modifications du même article menées de front sont gardées toutes les deux."""

    def setUp(self):
        self.auteur = compte()
        self.article = Article.objects.create(
            title="Illustré", content="Contenu d'essai.", author=self.auteur, cover=photo(),
        )
        self.ancienne_image = self.article.cover.name

    def modifier(self, champs):
        return modifier_en_json(Client(), self.article, self.auteur, champs)

    def envoyer_une_image(self):
        return patch_multipart(Client(), self.article, self.auteur, {"cover": photo()})

    def croiser(self, premiere, seconde, pause):
        """Suspend `premiere` dans `serializers.<pause>` le temps de `seconde`, puis relit l'article."""
        reponses = self.course(premiere, seconde, serializers, pause)

        self.assertEqual([reponse.status_code for reponse in reponses], [200, 200])
        self.article.refresh_from_db()
        self.assertNotEqual(self.article.cover.name, self.ancienne_image)
        self.assertTrue(self.article.cover.storage.exists(self.article.cover.name))

    def test_le_titre_change_pendant_l_envoi_d_une_image(self):
        self.croiser(
            self.envoyer_une_image, lambda: self.modifier({"title": "Retitré"}), "preparer_couverture",
        )

        self.assertEqual(self.article.title, "Retitré")

    def test_l_image_change_pendant_l_envoi_d_un_contenu(self):
        self.croiser(
            lambda: self.modifier({"content": "Un contenu neuf."}), self.envoyer_une_image,
            "sans_retour_chariot",
        )

        self.assertEqual(self.article.content, "Un contenu neuf.")

    def test_l_auteur_remplace_pendant_sa_modification_recoit_403(self):
        autre = compte("autre@example.com")

        reponse, _ = self.course(
            lambda: self.modifier({"content": "Un contenu neuf."}),
            lambda: Article.objects.filter(pk=self.article.pk).update(author=autre),
            serializers, "sans_retour_chariot",
        )

        self.assertEqual(reponse.status_code, 403)
        self.article.refresh_from_db()
        self.assertEqual(self.article.content, "Contenu d'essai.")

    def test_un_titre_change_apres_la_relecture_attend_l_enregistrement(self):
        # Tombe sans le verrou de l'article : save() réécrirait l'ancien titre par-dessus le nouveau.
        reponse, _ = self.course(
            lambda: self.modifier({"content": "Un contenu neuf."}),
            lambda: Article.objects.filter(pk=self.article.pk).update(title="Retitré"),
            Article, "save",
        )

        self.assertEqual(reponse.status_code, 200)
        self.article.refresh_from_db()
        self.assertEqual(self.article.title, "Retitré")
        self.assertEqual(self.article.content, "Un contenu neuf.")


class CategorieSupprimeeTests(CourseTestCase):
    """Une catégorie choisie puis supprimée pendant l'envoi : un refus sur son champ, jamais une 500."""

    def setUp(self):
        self.auteur = compte()
        self.categorie = Category.objects.create(name="Design", slug="design")

    def creer(self):
        return creer_en_json(Client(), self.auteur, category_slugs=["design"])

    def supprimer(self):
        try:
            Category.objects.filter(pk=self.categorie.pk).delete()
        except IntegrityError:
            return "refusée"
        return "supprimée"

    def test_une_creation_est_refusee_sur_son_champ(self):
        reponse, _ = self.course(self.creer, self.supprimer, ArticleViewSet, "perform_create")

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("category_slugs", reponse.json())
        self.assertFalse(Article.objects.exists())

    def test_une_modification_est_refusee_sur_son_champ(self):
        article = Article.objects.create(title="Article", content="Un contenu.", author=self.auteur)

        reponse, _ = self.course(
            lambda: modifier_en_json(
                Client(), article, self.auteur, {"title": "Retitré", "category_slugs": ["design"]},
            ),
            self.supprimer, ArticleViewSet, "perform_update",
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("category_slugs", reponse.json())
        article.refresh_from_db()
        self.assertEqual(article.title, "Article")

    def test_une_suppression_apres_la_relecture_attend_l_article(self):
        # Tombe sans le verrou des catégories : la clé étrangère de l'article lèverait une 500.
        reponse, suppression = self.course(self.creer, self.supprimer, Article, "save")

        self.assertEqual(reponse.status_code, 201)
        self.assertEqual(suppression, "refusée")
        self.assertQuerySetEqual(Article.objects.get().categories.all(), [self.categorie])
