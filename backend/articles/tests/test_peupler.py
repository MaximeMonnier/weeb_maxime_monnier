from io import StringIO
from unittest.mock import patch

from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings

from accounts.models import CustomUser
from config.outils_de_test import CourseTestCase, compte

from ..management.commands import peupler_articles
from ..management.commands.peupler_articles import DEMO_AUTHOR_EMAIL, demo_author
from ..models import Article, Category
from ..texte import texte_brut
from ..views import LONGUEUR_EXTRAIT
from .outils import fichiers_de_couverture


@override_settings(DEBUG=True)
class PeuplerArticlesTests(TestCase):
    """La commande peuple la base une fois ; DEBUG forcé, test.py et le runner le figeant."""

    def peupler(self):
        call_command("peupler_articles", stdout=StringIO())

    def demonstration(self):
        return Article.objects.filter(author__email=DEMO_AUTHOR_EMAIL)

    def test_la_commande_publie_30_articles_en_sections(self):
        """L'ouverture dépasse l'extrait et reste sans syntaxe : c'est elle que la carte coupe."""
        self.peupler()

        self.assertEqual(self.demonstration().count(), 30)
        self.assertEqual(self.demonstration().values("title").distinct().count(), 30)
        for article in self.demonstration():
            ouverture = article.content.split("\n\n")[0]
            self.assertGreater(len(ouverture), LONGUEUR_EXTRAIT)
            for syntaxe in ("#", "*", "["):
                self.assertNotIn(syntaxe, ouverture)
            self.assertEqual(article.content.count("\n## "), 4)
            self.assertGreaterEqual(len(article.content), 1500)

    def test_les_articles_de_demonstration_sont_publies_avec_leur_date(self):
        """bulk_create ne passe pas par save() : sans la date posée par la commande, elle resterait nulle."""
        self.peupler()

        self.assertEqual(self.demonstration().filter(status=Article.Statut.PUBLIE).count(), 30)
        self.assertFalse(self.demonstration().filter(published_at__isnull=True).exists())

    def test_chaque_article_peuple_a_un_texte(self):
        """bulk_create et bulk_update ne passent pas par save() : la commande pose le texte brut elle-même."""
        Article.objects.create(title="Premiers pas : l'accessibilité", content="Ancien texte.", author=demo_author())

        self.peupler()

        for article in self.demonstration():
            self.assertEqual(article.texte, texte_brut(article.content))
            self.assertNotIn("##", article.texte)
            self.assertNotIn("**", article.texte)

    def test_un_article_deja_publie_est_reecrit_sur_place(self):
        """Même auteur et même titre : le texte change, l'identité et l'image restent."""
        titre = "Premiers pas : l'accessibilité"
        existant = Article.objects.create(
            title=titre,
            content="Ancien texte.",
            author=demo_author(),
            cover="articles/choisie-par-l-auteur.jpg",
        )

        self.peupler()

        reecrit = self.demonstration().get(title=titre)
        self.assertEqual(reecrit.pk, existant.pk)
        self.assertEqual(reecrit.cover.name, "articles/choisie-par-l-auteur.jpg")
        self.assertIn("\n## ", reecrit.content)
        self.assertGreater(reecrit.updated_at, existant.updated_at)
        self.assertEqual(self.demonstration().count(), 30)

    def test_un_article_de_demonstration_supprime_est_republie(self):
        """Un article se reconnaît à son auteur puis à son titre, pas au titre seul."""
        self.peupler()
        disparu = self.demonstration().first()
        disparu.delete()
        Article.objects.create(
            title=disparu.title, content="Contenu.", author=compte("membre@example.com"),
        )

        self.peupler()

        self.assertEqual(self.demonstration().count(), 30)
        self.assertTrue(self.demonstration().filter(title=disparu.title).exists())

    def test_chaque_article_de_demonstration_a_sa_propre_image(self):
        """Une copie par article : en supprimer un ne prive pas les autres de leur image."""
        avant = fichiers_de_couverture()

        self.peupler()

        couvertures = [article.cover for article in self.demonstration()]
        self.assertTrue(all(couvertures))
        self.assertEqual(len({couverture.name for couverture in couvertures}), 30)
        # MEDIA_ROOT sert à toute la suite : seuls comptent les fichiers de ce lancement.
        self.assertEqual(len(fichiers_de_couverture()) - len(avant), 30)

    def test_les_articles_sans_image_et_a_l_ancien_texte_sont_completes(self):
        """Un article à la fois sans image et à réécrire est dans les deux listes."""
        self.peupler()
        self.demonstration().update(cover="", content="Ancien texte.")
        sortie = StringIO()

        call_command("peupler_articles", stdout=sortie)

        self.assertEqual(Article.objects.count(), 30)
        self.assertFalse(self.demonstration().filter(cover="").exists())
        for article in self.demonstration():
            self.assertIn("\n## ", article.content)
        self.assertIn("0 article(s) publié(s)", sortie.getvalue())
        self.assertIn("30 réécrit(s)", sortie.getvalue())
        self.assertIn("30 image(s) posée(s)", sortie.getvalue())

    def test_un_article_sans_image_et_a_jour_recoit_son_image(self):
        """Dans la seule liste des articles sans image : son image doit être enregistrée."""
        self.peupler()
        self.demonstration().update(cover="")
        sortie = StringIO()

        call_command("peupler_articles", stdout=sortie)

        self.assertFalse(self.demonstration().filter(cover="").exists())
        self.assertIn("0 réécrit(s)", sortie.getvalue())
        self.assertIn("30 image(s) posée(s)", sortie.getvalue())

    def test_une_transaction_annulee_ne_laisse_aucun_fichier(self):
        avant = fichiers_de_couverture()

        with (
            patch.object(Article.objects, "bulk_create", side_effect=RuntimeError),
            self.assertRaises(RuntimeError),
        ):
            self.peupler()

        self.assertFalse(Article.objects.exists())
        self.assertEqual(fichiers_de_couverture(), avant)

    def test_un_second_lancement_ne_pose_aucune_image(self):
        self.peupler()
        avant = fichiers_de_couverture()
        sortie = StringIO()

        call_command("peupler_articles", stdout=sortie)

        self.assertEqual(fichiers_de_couverture(), avant)
        self.assertIn("0 image(s) posée(s)", sortie.getvalue())
        self.assertIn("0 réécrit(s)", sortie.getvalue())
        self.assertEqual(Article.objects.count(), 30)
        self.assertEqual(CustomUser.objects.filter(email=DEMO_AUTHOR_EMAIL).count(), 1)

    def test_une_image_deja_posee_est_gardee(self):
        self.peupler()
        illustre = self.demonstration().first()
        illustre.cover = "articles/choisie-par-l-auteur.jpg"
        illustre.save()

        self.peupler()

        illustre.refresh_from_db()
        self.assertEqual(illustre.cover.name, "articles/choisie-par-l-auteur.jpg")

    def test_l_article_d_un_autre_auteur_reste_intact(self):
        """Même titre qu'un article de la démo : c'est l'auteur qui décide, pas le titre."""
        self.peupler()
        autre = Article.objects.create(
            title=self.demonstration().first().title,
            content="Contenu.",
            author=compte("membre@example.com"),
        )

        self.peupler()

        autre.refresh_from_db()
        self.assertFalse(autre.cover)
        self.assertEqual(autre.content, "Contenu.")

    def test_chaque_article_de_demonstration_a_sa_categorie(self):
        """Une catégorie par article, la même au second lancement ; un article sans catégorie reçoit celle de son sujet."""
        self.peupler()

        self.assertEqual(Category.objects.count(), 4)
        for article in self.demonstration():
            self.assertEqual(article.categories.count(), 1)
        accessibilite = self.demonstration().get(title="Premiers pas : l'accessibilité")
        self.assertEqual(accessibilite.categories.get().slug, "design")
        mots_de_passe = self.demonstration().get(title="Cinq idées reçues sur la sécurité des mots de passe")
        self.assertEqual(mots_de_passe.categories.get().slug, "securite-et-deploiement")

        accessibilite.categories.clear()
        self.peupler()

        self.assertEqual(Category.objects.count(), 4)
        self.assertEqual(accessibilite.categories.get().slug, "design")
        for article in self.demonstration():
            self.assertEqual(article.categories.count(), 1)

    def test_une_categorie_choisie_dans_l_admin_est_gardee(self):
        """Une catégorie renommée garde son nom ; un article déjà rangé garde la sienne, seule."""
        self.peupler()
        design = Category.objects.get(slug="design")
        design.name = "Conception"
        design.save()
        article = self.demonstration().get(title="Premiers pas : l'accessibilité")
        choisie = Category.objects.create(name="Autre", slug="autre")
        article.categories.set([choisie])

        self.peupler()

        self.assertEqual(Category.objects.get(slug="design").name, "Conception")
        self.assertEqual(list(article.categories.all()), [choisie])

    def test_l_auteur_de_demonstration_ne_peut_pas_se_connecter(self):
        self.peupler()

        auteur = CustomUser.objects.get(email=DEMO_AUTHOR_EMAIL)
        self.assertFalse(auteur.is_active)
        self.assertFalse(auteur.has_usable_password())

    def test_un_compte_ouvert_a_l_adresse_de_demonstration_arrete_la_commande(self):
        """L'adresse est publique dans le dépôt : le compte d'un tiers ne doit rien signer."""
        for cas, champs in (
            ("actif", {"password": None}),
            ("inactif avec un mot de passe", {"is_active": False}),
        ):
            with self.subTest(cas):
                CustomUser.objects.filter(email=DEMO_AUTHOR_EMAIL).delete()
                compte(DEMO_AUTHOR_EMAIL, **champs)

                with self.assertRaisesMessage(CommandError, f"Le compte {DEMO_AUTHOR_EMAIL} est ouvert"):
                    self.peupler()

                self.assertFalse(Article.objects.exists())

    @override_settings(DEBUG=False)
    def test_la_commande_refuse_quand_debug_vaut_false(self):
        with self.assertRaises(CommandError):
            self.peupler()

        self.assertFalse(Article.objects.exists())
        self.assertFalse(CustomUser.objects.filter(email=DEMO_AUTHOR_EMAIL).exists())

    @override_settings(DEBUG=False)
    def test_avec_production_la_commande_passe_quand_debug_vaut_false(self):
        call_command("peupler_articles", "--production", stdout=StringIO())

        self.assertEqual(self.demonstration().count(), 30)


@override_settings(DEBUG=True)
class PeuplementConcurrentTests(CourseTestCase):
    """Ce qui change pendant que la commande tourne n'est pas écrasé."""

    def test_une_image_changee_pendant_la_commande_reste(self):
        def peupler():
            call_command("peupler_articles", stdout=StringIO())

        peupler()
        article = Article.objects.first()
        ligne = Article.objects.filter(pk=article.pk)
        ligne.update(content="Ancien texte.")

        self.course(
            peupler,
            lambda: ligne.update(cover="articles/choisie-par-l-auteur.jpg"),
            peupler_articles, "texte_brut",
        )

        article.refresh_from_db()
        self.assertEqual(article.cover.name, "articles/choisie-par-l-auteur.jpg")
        self.assertIn("\n## ", article.content)
