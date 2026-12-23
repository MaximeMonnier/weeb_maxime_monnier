import struct
import zlib
from io import BytesIO

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test.client import BOUNDARY, MULTIPART_CONTENT, encode_multipart
from django.urls import reverse
from PIL import ExifTags, Image, ImageCms

from config.outils_de_test import porteur

from ..couverture import TAILLE_COUVERTURE_MAX
from ..models import Article

CONTENU_D_ESSAI = "Contenu d'essai."


def article_date(date, **champs):
    """Un article créé à `date` : auto_now_add écrase la date passée à create(), d'où l'UPDATE."""
    article = Article.objects.create(**champs)
    Article.objects.filter(pk=article.pk).update(created_at=date)
    return article


def creer_en_json(client, auteur, **champs):
    """POST JSON d'un article ; `champs` complète ou remplace le titre et le contenu."""
    return client.post(
        reverse("article-list"),
        {"title": "Essai", "content": CONTENU_D_ESSAI, **champs},
        content_type="application/json",
        headers=porteur(auteur),
    )


def creer_en_multipart(client, auteur, **champs):
    """POST multipart, comme un formulaire avec fichier."""
    return client.post(
        reverse("article-list"),
        {"title": "Essai", "content": CONTENU_D_ESSAI, **champs},
        headers=porteur(auteur),
    )


def modifier_en_json(client, article, auteur, champs):
    """PATCH JSON de l'article, sous le jeton de `auteur`."""
    return client.patch(
        reverse("article-detail", args=[article.pk]),
        champs,
        content_type="application/json",
        headers=porteur(auteur),
    )


def patch_multipart(client, article, auteur, champs):
    """PATCH multipart de l'article par son auteur : le client de test n'encode en multipart que le POST."""
    return client.patch(
        reverse("article-detail", args=[article.pk]),
        encode_multipart(BOUNDARY, champs),
        content_type=MULTIPART_CONTENT,
        headers=porteur(auteur),
    )


def ajouter_par_l_admin(client, auteur, **champs):
    """Formulaire d'ajout de l'admin ; `client` porte déjà la session d'un superutilisateur."""
    return client.post(
        reverse("admin:articles_article_add"),
        {
            "title": "Essai", "content": CONTENU_D_ESSAI, "author": auteur.pk,
            "status": Article.Statut.PUBLIE, **champs,
        },
    )


def modifier_par_l_admin(client, article, **champs):
    """Modification par l'admin : titre, contenu et auteur repris, statut publié, catégories non envoyées."""
    return client.post(
        reverse("admin:articles_article_change", args=[article.pk]),
        {
            "title": article.title, "content": article.content, "author": article.author_id,
            "status": Article.Statut.PUBLIE, **champs,
        },
    )


def photo(nom="photo.jpg", format_pillow="JPEG", taille=(2, 2), mode="RGB", **options):
    """Une vraie image, du format demandé, sous le nom annoncé ; options va à Image.save."""
    return en_fichier(Image.new(mode, taille), nom, format_pillow, **options)


def en_fichier(image, nom, format_pillow, **options):
    """L'image Pillow donnée, en fichier envoyé ; options va à Image.save."""
    contenu = BytesIO()
    image.save(contenu, format_pillow, **options)
    return SimpleUploadedFile(nom, contenu.getvalue())


def png_a_couleur_transparente(profondeur, type_de_couleur, pixels, transparente):
    """Un PNG d'une ligne, écrit octet par octet : Pillow n'en produit ni en 48 bits ni en gris de 2 ou 4 bits."""
    def bloc(nom, contenu):
        return struct.pack(">I", len(contenu)) + nom + contenu + struct.pack(">I", zlib.crc32(nom + contenu))

    canaux = 3 if type_de_couleur == 2 else 1
    largeur = len(pixels) * 8 // (profondeur * canaux)
    return SimpleUploadedFile("image.png", b"".join((
        b"\x89PNG\r\n\x1a\n",
        bloc(b"IHDR", struct.pack(">IIBBBBB", largeur, 1, profondeur, type_de_couleur, 0, 0, 0)),
        bloc(b"tRNS", struct.pack(f">{canaux}H", *transparente)),
        bloc(b"IDAT", zlib.compress(b"\0" + pixels)),
        bloc(b"IEND", b""),
    )))


def jpeg_trop_lourd():
    """Un JPEG valide, gonflé au-delà de la taille admise."""
    return SimpleUploadedFile("lourde.jpg", photo().read() + b"\0" * (TAILLE_COUVERTURE_MAX + 1))


def jpeg_tronque():
    """Du bruit coupé en deux : un aplat coupé perd son en-tête, refusé par Django avant le réencodage."""
    bruit = BytesIO()
    Image.effect_noise((64, 64), 50).save(bruit, "JPEG")
    contenu = bruit.getvalue()
    return SimpleUploadedFile("coupee.jpg", contenu[:len(contenu) // 2])


def exif_avec_position():
    """Des métadonnées qui désignent l'appareil et le lieu de la prise de vue."""
    exif = Image.Exif()
    exif[ExifTags.Base.Make] = "Téléphone"
    exif[ExifTags.IFD.GPSInfo] = {ExifTags.GPS.GPSLatitude: (48.0, 51.0, 24.0)}
    return exif


def profil_srgb():
    """Un profil de couleur ICC."""
    return ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()


def png_au_texte_piege():
    """PNG de 50 Ko dont le bloc de texte se décompresse en 50 Mo : verify() n'en lit que le CRC."""
    png = photo("piege.png", "PNG").read()
    texte = b"k\0\0" + zlib.compress(b"a" * 50_000_000)
    bloc = struct.pack(">I", len(texte)) + b"zTXt" + texte + struct.pack(">I", zlib.crc32(b"zTXt" + texte))
    fin = png.rfind(b"IEND") - 4
    return SimpleUploadedFile("piege.png", png[:fin] + bloc + png[fin:])


def couverture_stockee(response):
    """Le fichier enregistré pour l'article que la réponse décrit, ouvert par Pillow."""
    return Image.open(settings.MEDIA_ROOT / "articles" / response.json()["cover"].rsplit("/", 1)[1])


def fichiers_de_couverture():
    dossier = settings.MEDIA_ROOT / "articles"
    return {fichier.name for fichier in dossier.iterdir()} if dossier.exists() else set()
