from django.conf import settings
from django.test import TestCase
from django.utils.html import escape
from PIL import Image

from config.outils_de_test import superutilisateur

from ..admin import ArticleAdminForm
from ..models import Article
from .outils import (
    ajouter_par_l_admin,
    exif_avec_position,
    fichiers_de_couverture,
    jpeg_tronque,
    jpeg_trop_lourd,
    modifier_par_l_admin,
    photo,
)


class ArticleAdminCouvertureTests(TestCase):
    """L'admin contrôle les couvertures comme l'API, par la même fonction."""

    def setUp(self):
        self.superutilisateur = superutilisateur()
        self.client.force_login(self.superutilisateur)

    def ajouter(self, cover):
        return ajouter_par_l_admin(self.client, self.superutilisateur, cover=cover)

    def test_une_image_envoyee_par_l_admin_est_reencodee_sans_gps(self):
        response = self.ajouter(photo("vacances.jpg", exif=exif_avec_position()))

        self.assertEqual(response.status_code, 302)
        couverture = Article.objects.get().cover.name
        self.assertRegex(couverture, r"^articles/[0-9a-f]{32}\.webp$")
        with Image.open(settings.MEDIA_ROOT / couverture) as image:
            self.assertEqual(image.format, "WEBP")
            self.assertEqual(dict(image.getexif()), {})

    def test_l_admin_refuse_un_gif_une_image_tronquee_et_une_image_de_plus_de_5_mo(self):
        refus = {
            "GIF": (photo("anime.gif", "GIF"), "Formats acceptés : JPEG, PNG et WebP."),
            "plus de 5 Mo": (jpeg_trop_lourd(), "L'image dépasse 5 Mo."),
            # Le message du champ de Django : la clé `invalid_image` n'est pas dans MESSAGES_COUVERTURE.
            "JPEG tronqué": (
                jpeg_tronque(),
                ArticleAdminForm().fields["cover"].error_messages["invalid_image"],
            ),
        }
        avant = fichiers_de_couverture()
        for cas, (fichier, message) in refus.items():
            with self.subTest(cas=cas):
                response = self.ajouter(fichier)

                self.assertEqual(response.status_code, 200)
                self.assertContains(response, escape(message))
        self.assertFalse(Article.objects.exists())
        self.assertEqual(fichiers_de_couverture(), avant)


class ArticleAdminModificationTests(TestCase):
    """Une modification sans nouvelle image ne passe pas par le contrôle des couvertures."""

    def setUp(self):
        self.superutilisateur = superutilisateur()
        self.client.force_login(self.superutilisateur)
        self.article = Article.objects.create(
            title="Illustré",
            content="Contenu d'essai.",
            author=self.superutilisateur,
            cover=photo(),
        )
        self.couverture = self.article.cover.name

    def modifier(self, **champs):
        return modifier_par_l_admin(self.client, self.article, title="Retitré", **champs)

    def test_une_modification_sans_nouvelle_image_garde_la_couverture(self):
        response = self.modifier()

        self.assertEqual(response.status_code, 302)
        self.article.refresh_from_db()
        self.assertEqual(self.article.title, "Retitré")
        self.assertEqual(self.article.cover.name, self.couverture)

    def test_la_case_effacer_retire_la_couverture(self):
        response = self.modifier(**{"cover-clear": "on"})

        self.assertEqual(response.status_code, 302)
        self.article.refresh_from_db()
        self.assertFalse(self.article.cover)
