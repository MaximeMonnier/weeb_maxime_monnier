import struct
import zlib
from io import BytesIO

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test.client import BOUNDARY, MULTIPART_CONTENT, encode_multipart
from django.urls import reverse
from PIL import Image

from config.outils_de_test import porteur

from ..models import Article


def article_date(date, **champs):
    """Un article créé à `date` : auto_now_add écrase la date passée à create(), d'où l'UPDATE."""
    article = Article.objects.create(**champs)
    Article.objects.filter(pk=article.pk).update(created_at=date)
    return article


def patch_multipart(client, article, auteur, champs):
    """PATCH multipart de l'article par son auteur : le client de test n'encode en multipart que le POST."""
    return client.patch(
        reverse("article-detail", args=[article.pk]),
        encode_multipart(BOUNDARY, champs),
        content_type=MULTIPART_CONTENT,
        headers=porteur(auteur),
    )


def photo(nom="photo.jpg", format_pillow="JPEG", taille=(2, 2), mode="RGB", **options):
    """Une vraie image, du format demandé, sous le nom annoncé ; options va à Image.save."""
    contenu = BytesIO()
    Image.new(mode, taille).save(contenu, format_pillow, **options)
    return SimpleUploadedFile(nom, contenu.getvalue())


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
