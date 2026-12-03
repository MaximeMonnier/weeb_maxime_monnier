from io import BytesIO
from unittest.mock import patch

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction
from django.test import TestCase
from django.test.client import BOUNDARY, MULTIPART_CONTENT, encode_multipart
from django.urls import reverse
from django.utils.html import escape
from PIL import ExifTags, Image, ImageCms

from config.outils_de_test import MOT_DE_PASSE, compte, porteur, superutilisateur

from ..admin import ArticleAdminForm
from ..models import Article
from ..couverture import TAILLE_COUVERTURE_MAX
from .outils import couverture_stockee, fichiers_de_couverture, photo, png_au_texte_piege


class ArticleCouvertureTests(TestCase):
    """La couverture sort en URL absolue, que le front n'a pas à recoller à l'adresse de l'API."""

    # Le plus petit GIF valide : un pixel transparent.
    GIF = (
        b"GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00"
        b"\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;"
    )

    def setUp(self):
        self.article = Article.objects.create(
            title="Article illustré", content="Contenu.", author=compte("auteur@example.com"),
        )

    def couvertures(self):
        """La couverture rendue par la liste et par le détail."""
        liste = self.client.get(reverse("article-list")).json()["results"][0]
        detail = self.client.get(reverse("article-detail", args=[self.article.pk])).json()
        return {"liste": liste["cover"], "détail": detail["cover"]}

    def test_un_article_sans_image_rend_null(self):
        for vue, couverture in self.couvertures().items():
            with self.subTest(vue=vue):
                self.assertIsNone(couverture)

    def test_un_article_illustre_rend_l_url_absolue_de_son_image(self):
        self.article.cover = SimpleUploadedFile("couverture.gif", self.GIF, "image/gif")
        self.article.save()

        for vue, couverture in self.couvertures().items():
            with self.subTest(vue=vue):
                self.assertEqual(couverture, f"http://testserver{self.article.cover.url}")
                self.assertTrue(couverture.startswith("http://testserver/media/articles/"))


class ArticleEnvoiCouvertureTests(TestCase):
    """L'auteur joint ou retire l'image ; chaque contrôle porte sur le contenu."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")

    def creer(self, **champs):
        """POST multipart, comme un formulaire avec fichier."""
        return self.client.post(
            reverse("article-list"),
            {"title": "Essai", "content": "Contenu d'essai.", **champs},
            headers=porteur(self.auteur),
        )

    def modifier(self, article, champs):
        # Le client de test n'encode en multipart que le POST.
        return self.client.patch(
            reverse("article-detail", args=[article.pk]),
            encode_multipart(BOUNDARY, champs),
            content_type=MULTIPART_CONTENT,
            headers=porteur(self.auteur),
        )

    def test_l_image_est_enregistree_sous_un_nom_aleatoire(self):
        response = self.creer(cover=photo("photo.jpg"))

        self.assertEqual(response.status_code, 201)
        nom = response.json()["cover"].rsplit("/", 1)[1]
        self.assertNotIn("photo", nom)
        self.assertRegex(nom, r"^[0-9a-f]{32}\.webp$")
        self.assertIn(nom, fichiers_de_couverture())

    def test_chaque_format_accepte_est_enregistre_en_webp(self):
        for format_pillow in ("JPEG", "PNG", "WEBP"):
            with self.subTest(format=format_pillow):
                response = self.creer(cover=photo("photo.jpg", format_pillow))

                self.assertEqual(response.status_code, 201)
                with couverture_stockee(response) as image:
                    self.assertEqual(image.format, "WEBP")

    def test_un_jpeg_a_plusieurs_images_est_accepte(self):
        mpo = photo("photo.jpg", "MPO", save_all=True, append_images=[Image.new("RGB", (2, 2))])

        response = self.creer(cover=mpo)

        self.assertEqual(response.status_code, 201)
        with couverture_stockee(response) as image:
            self.assertEqual(image.format, "WEBP")

    def test_deux_envois_du_meme_nom_ne_s_ecrasent_pas(self):
        premiere = self.creer(cover=photo("photo.jpg")).json()["cover"]
        seconde = self.creer(cover=photo("photo.jpg")).json()["cover"]

        self.assertNotEqual(premiere, seconde)
        self.assertLessEqual(
            {premiere.rsplit("/", 1)[1], seconde.rsplit("/", 1)[1]}, fichiers_de_couverture(),
        )

    def test_les_fichiers_refuses_ne_laissent_ni_article_ni_fichier(self):
        trop_lourde = photo().read() + b"\0" * (TAILLE_COUVERTURE_MAX + 1)
        # Du bruit : un aplat coupé perd son en-tête, refusé par Django avant le réencodage.
        bruit = BytesIO()
        Image.effect_noise((64, 64), 50).save(bruit, "JPEG")
        refus = {
            "JPEG tronqué": SimpleUploadedFile("coupee.jpg", bruit.getvalue()[:len(bruit.getvalue()) // 2]),
            "PNG au texte piégé": png_au_texte_piege(),
            "texte renommé": SimpleUploadedFile("photo.jpg", b"Ceci n'est pas une image."),
            "SVG": SimpleUploadedFile(
                "dessin.svg", b'<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>',
            ),
            "GIF": photo("anime.gif", "GIF"),
            "plus de 5 Mo": SimpleUploadedFile("lourde.jpg", trop_lourde),
            "fichier vide": SimpleUploadedFile("vide.jpg", b""),
        }
        avant = fichiers_de_couverture()
        for cas, fichier in refus.items():
            with self.subTest(cas=cas):
                response = self.creer(cover=fichier)

                self.assertEqual(response.status_code, 400)
                self.assertEqual(list(response.json()), ["cover"])
                self.assertEqual(len(response.json()["cover"]), 1)
        self.assertFalse(Article.objects.exists())
        self.assertEqual(fichiers_de_couverture(), avant)

    def test_le_message_de_taille_est_en_francais(self):
        response = self.creer(
            cover=SimpleUploadedFile("lourde.jpg", b"\0" * (TAILLE_COUVERTURE_MAX + 1)),
        )

        self.assertEqual(response.json(), {"cover": ["L'image dépasse 5 Mo."]})

    @patch("articles.couverture.PIXELS_COUVERTURE_MAX", 100)
    def test_une_image_de_trop_de_pixels_est_refusee(self):
        """Le plafond abaissé tient lieu de bombe : une vraie pèserait des centaines de Mo."""
        self.assertEqual(self.creer(cover=photo(taille=(10, 10))).status_code, 201)

        response = self.creer(cover=photo(taille=(11, 10)))

        self.assertEqual(response.status_code, 400)
        self.assertIn("mégapixels", response.json()["cover"][0])

    def test_un_envoi_json_sans_image_reste_accepte(self):
        response = self.client.post(
            reverse("article-list"),
            {"title": "Sans image", "content": "Contenu d'essai."},
            content_type="application/json",
            headers=porteur(self.auteur),
        )

        self.assertEqual(response.status_code, 201)
        self.assertIsNone(response.json()["cover"])

    def test_un_patch_json_avec_cover_null_retire_l_image(self):
        article = Article.objects.get(pk=self.creer(cover=photo()).json()["id"])

        response = self.client.patch(
            reverse("article-detail", args=[article.pk]),
            {"cover": None},
            content_type="application/json",
            headers=porteur(self.auteur),
        )

        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()["cover"])

    def test_un_patch_sans_cover_garde_l_image(self):
        article = Article.objects.get(pk=self.creer(cover=photo()).json()["id"])
        couverture = article.cover.name

        response = self.modifier(article, {"title": "Nouveau titre"})

        self.assertEqual(response.status_code, 200)
        article.refresh_from_db()
        self.assertEqual(article.cover.name, couverture)
        self.assertTrue(article.cover.storage.exists(couverture))


class ArticleNettoyageCouvertureTests(TestCase):
    """L'image reçue est redressée, réduite et dépouillée de ses métadonnées avant d'être gardée."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")

    def stocker(self, fichier):
        """Publie un article illustré et ouvre l'image que le serveur a gardée."""
        response = self.client.post(
            reverse("article-list"),
            {"title": "Essai", "content": "Contenu d'essai.", "cover": fichier},
            headers=porteur(self.auteur),
        )
        self.assertEqual(response.status_code, 201)
        return couverture_stockee(response)

    def test_la_position_gps_et_le_xmp_ne_sont_pas_gardes(self):
        exif = Image.Exif()
        exif[ExifTags.Base.Make] = "Téléphone"
        exif[ExifTags.IFD.GPSInfo] = {ExifTags.GPS.GPSLatitude: (48.0, 51.0, 24.0)}

        with self.stocker(photo(exif=exif, xmp=b"<x:xmpmeta>lieu</x:xmpmeta>")) as image:
            self.assertEqual(dict(image.getexif()), {})
            self.assertNotIn("xmp", image.info)

    def test_une_grande_photo_est_reduite_et_une_petite_gardee(self):
        for taille, attendue in (((4000, 3000), (1600, 1200)), ((800, 600), (800, 600))):
            with self.subTest(taille=taille), self.stocker(photo(taille=taille)) as image:
                self.assertEqual(image.size, attendue)

    def test_une_photo_marquee_orientation_6_est_gardee_en_portrait(self):
        exif = Image.Exif()
        exif[ExifTags.Base.Orientation] = 6

        with self.stocker(photo(taille=(4000, 3000), exif=exif)) as image:
            self.assertEqual(image.size, (1200, 1600))

    def test_la_transparence_d_un_png_est_gardee(self):
        with self.stocker(photo("logo.png", "PNG", mode="RGBA")) as image:
            self.assertEqual(image.mode, "RGBA")

    def test_le_profil_de_couleur_est_garde(self):
        profil = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()

        with self.stocker(photo(icc_profile=profil)) as image:
            self.assertEqual(image.info.get("icc_profile"), profil)

    def test_le_profil_d_une_image_grise_ou_cmjn_n_est_pas_recopie(self):
        """Passée en RGB par le WebP, elle n'a plus les pixels que son profil décrit."""
        profil = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()
        for mode in ("L", "CMYK"):
            with self.subTest(mode=mode), self.stocker(photo(mode=mode, icc_profile=profil)) as image:
                self.assertEqual(image.mode, "RGB")
                self.assertIsNone(image.info.get("icc_profile"))


class ArticleAdminCouvertureTests(TestCase):
    """L'admin contrôle les couvertures comme l'API, par la même fonction."""

    def setUp(self):
        self.superutilisateur = superutilisateur()
        self.client.force_login(self.superutilisateur)

    def ajouter(self, cover):
        return self.client.post(
            reverse("admin:articles_article_add"),
            {
                "title": "Depuis l'admin",
                "content": "Contenu d'essai.",
                "author": self.superutilisateur.pk,
                "status": Article.Statut.PUBLIE,
                "cover": cover,
            },
        )

    def test_une_image_envoyee_par_l_admin_est_reencodee_sans_gps(self):
        exif = Image.Exif()
        exif[ExifTags.Base.Make] = "Téléphone"
        exif[ExifTags.IFD.GPSInfo] = {ExifTags.GPS.GPSLatitude: (48.0, 51.0, 24.0)}

        response = self.ajouter(photo("vacances.jpg", exif=exif))

        self.assertEqual(response.status_code, 302)
        couverture = Article.objects.get().cover.name
        self.assertRegex(couverture, r"^articles/[0-9a-f]{32}\.webp$")
        with Image.open(settings.MEDIA_ROOT / couverture) as image:
            self.assertEqual(image.format, "WEBP")
            self.assertEqual(dict(image.getexif()), {})

    def test_l_admin_refuse_un_gif_une_image_tronquee_et_une_image_de_plus_de_5_mo(self):
        trop_lourde = photo().read() + b"\0" * (TAILLE_COUVERTURE_MAX + 1)
        bruit = BytesIO()
        Image.effect_noise((64, 64), 50).save(bruit, "JPEG")
        tronquee = bruit.getvalue()[:len(bruit.getvalue()) // 2]
        refus = {
            "GIF": (photo("anime.gif", "GIF"), "Formats acceptés : JPEG, PNG et WebP."),
            "plus de 5 Mo": (SimpleUploadedFile("lourde.jpg", trop_lourde), "L'image dépasse 5 Mo."),
            # Le message du champ de Django : la clé `invalid_image` n'est pas dans MESSAGES_COUVERTURE.
            "JPEG tronqué": (
                SimpleUploadedFile("coupee.jpg", tronquee),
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
        return self.client.post(
            reverse("admin:articles_article_change", args=[self.article.pk]),
            {
                "title": "Retitré",
                "content": "Contenu d'essai.",
                "author": self.superutilisateur.pk,
                "status": Article.Statut.PUBLIE,
                **champs,
            },
        )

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


class ArticleImageOrphelineTests(TestCase):
    """Une image qu'aucun article ne désigne plus quitte le disque, une fois l'écriture validée."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")
        self.article = Article.objects.create(
            title="Illustré", content="Texte", author=self.auteur, cover=photo(),
        )
        self.image = self.article.cover.name

    def image_restee(self):
        return self.article.cover.storage.exists(self.image)

    def test_l_image_remplacee_est_effacee(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.patch(
                reverse("article-detail", args=[self.article.pk]),
                encode_multipart(BOUNDARY, {"cover": photo()}),
                content_type=MULTIPART_CONTENT,
                headers=porteur(self.auteur),
            )

        self.assertEqual(response.status_code, 200)
        self.assertFalse(self.image_restee())
        self.article.refresh_from_db()
        self.assertTrue(self.article.cover.storage.exists(self.article.cover.name))

    def test_l_image_retiree_est_effacee(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.patch(
                reverse("article-detail", args=[self.article.pk]),
                encode_multipart(BOUNDARY, {"cover": ""}),
                content_type=MULTIPART_CONTENT,
                headers=porteur(self.auteur),
            )

        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()["cover"])
        self.article.refresh_from_db()
        self.assertFalse(self.article.cover)
        self.assertFalse(self.image_restee())

    def test_l_image_d_un_article_supprime_est_effacee(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.delete(
                reverse("article-detail", args=[self.article.pk]), headers=porteur(self.auteur),
            )

        self.assertEqual(response.status_code, 204)
        self.assertFalse(self.image_restee())

    def test_un_compte_supprime_emporte_les_images_de_ses_articles(self):
        autre = Article.objects.create(
            title="Second", content="Texte", author=self.auteur, cover=photo(),
        ).cover.name

        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.delete(
                reverse("account-delete"),
                {"password": MOT_DE_PASSE},
                content_type="application/json",
                headers=porteur(self.auteur),
            )

        self.assertEqual(response.status_code, 204)
        self.assertFalse(self.image_restee())
        self.assertFalse(self.article.cover.storage.exists(autre))

    def test_une_suppression_annulee_garde_l_image(self):
        pk = self.article.pk
        with (
            self.captureOnCommitCallbacks(execute=True),
            self.assertRaises(RuntimeError),
            transaction.atomic(),
        ):
            self.article.delete()
            raise RuntimeError

        self.assertTrue(Article.objects.filter(pk=pk).exists())
        self.assertTrue(self.image_restee())

    def test_un_effacement_rate_ne_fait_pas_echouer_la_suppression(self):
        """L'article est déjà supprimé en base : un 500 annoncerait un échec qui n'a pas eu lieu."""
        with (
            patch.object(FileSystemStorage, "delete", side_effect=PermissionError),
            self.assertLogs("django", "ERROR"),
            self.captureOnCommitCallbacks(execute=True),
        ):
            response = self.client.delete(
                reverse("article-detail", args=[self.article.pk]), headers=porteur(self.auteur),
            )

        self.assertEqual(response.status_code, 204)
        self.assertFalse(Article.objects.exists())

    def test_un_enregistrement_sans_changement_d_image_la_garde(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.article.title = "Retitré"
            self.article.save()

        self.assertTrue(self.image_restee())
