"""Règle des couvertures, lue par l'API (CouvertureField) et l'admin (ArticleAdminForm) ; les photos de démonstration, fichiers du dépôt, n'y passent pas."""

from io import BytesIO
from uuid import uuid4

from django.core.files.base import ContentFile
from PIL import Image, ImageChops, ImageOps

TAILLE_COUVERTURE_MAX = 5 * 1024 * 1024
# Format lu par Pillow → nom montré, dans l'ordre du message.
NOMS_DES_FORMATS = {"JPEG": "JPEG", "PNG": "PNG", "WEBP": "WebP"}
# MPO : un JPEG à plusieurs images (photos HDR de téléphone) ; le WebP n'en garde que la première.
FORMATS_COUVERTURE = {*NOMS_DES_FORMATS, "MPO"}
# 40 mégapixels : une photo d'appareil passe, une bombe de décompression non.
PIXELS_COUVERTURE_MAX = 40_000_000
COTE_COUVERTURE_MAX = 1600

*_premiers_noms, _dernier_nom = NOMS_DES_FORMATS.values()

MESSAGES_COUVERTURE = {
    # `:g` écrit 5 et 2.5 comme le front, là où `//` arrondirait 2,5 Mo à 2.
    "trop_lourde": f"L'image dépasse {TAILLE_COUVERTURE_MAX / (1024 * 1024):g} Mo.",
    "format": f"Formats acceptés : {', '.join(_premiers_noms)} et {_dernier_nom}.",
    "trop_grande": (
        f"L'image est trop grande : {PIXELS_COUVERTURE_MAX // 1_000_000} mégapixels au plus."
    ),
}


class CouvertureRefusee(Exception):
    """Une couverture refusée ; `code` est une clé de MESSAGES_COUVERTURE, ou `invalid_image`."""

    def __init__(self, code):
        super().__init__(code)
        self.code = code


def controler_la_taille(fichier):
    """Refuse un fichier trop lourd, sans l'ouvrir."""
    if getattr(fichier, "size", 0) > TAILLE_COUVERTURE_MAX:
        raise CouvertureRefusee("trop_lourde")


def accorder_la_couleur_transparente(image):
    """Ramène la couleur transparente d'un PNG à l'échelle de ses pixels ; à appeler avant de les lire."""
    # Pillow ramène ces pixels à 8 bits, mais laisse la couleur telle qu'écrite dans le fichier.
    if image.format != "PNG" or "transparency" not in image.info:
        return
    transparente, codage = image.info["transparency"], image.tile[0].args
    if codage == "RGB;16B":
        # L'octet fort seul, comme les pixels : les teintes qu'il confond sont déjà la même à l'écran.
        image.info["transparency"] = tuple(canal >> 8 for canal in transparente)
    elif codage in ("L;2", "L;4"):
        image.info["transparency"] = transparente * {"L;2": 85, "L;4": 17}[codage]


def opacite_en_16_bits(image, transparente):
    """Le masque d'une image I;16 : 0 où le pixel vaut la couleur transparente, 255 ailleurs."""
    # Octet faible et octet fort lus comme deux canaux : Pillow ne sait pas comparer 16 bits d'un coup.
    canaux = Image.frombytes("LA", image.size, image.tobytes()).split()
    ecarts = [
        canal.point([0 if valeur == octet else 255 for valeur in range(256)])
        for canal, octet in zip(canaux, transparente.to_bytes(2, "little"))
    ]
    return ImageChops.lighter(*ecarts)


def en_pleines_couleurs(image):
    """L'image dans un mode que la réduction et le WebP rendent fidèlement."""
    transparente = image.info.get("transparency")
    # En 16 bits, le WebP écrête à 255 : presque tout sort blanc.
    if image.mode.startswith("I"):
        gris = image.point(lambda valeur: valeur / 256).convert("L")
        if image.mode != "I;16" or transparente is None:
            return gris
        # Sans quoi convert() chercherait la valeur 16 bits parmi les gris ramenés à 8.
        gris.info.pop("transparency", None)
        gris.putalpha(opacite_en_16_bits(image, transparente))
        return gris.convert("RGBA")
    # Avant la réduction, qui mêlerait la couleur transparente à ses voisines.
    if transparente is not None:
        return image.convert("RGBA")
    # En P ou 1, thumbnail prend un pixel sur deux : une trame disparaît.
    if image.mode in ("P", "1"):
        return image.convert("RGBA" if image.has_transparency_data else "RGB")
    return image


def reencoder_en_webp(fichier):
    """L'image redressée, ramenée à 1600 px de côté au plus, en WebP et sans EXIF ni XMP."""
    fichier.seek(0)
    image = Image.open(fichier)
    accorder_la_couleur_transparente(image)
    # Orientation appliquée avant de perdre l'EXIF, sinon une photo de téléphone reste couchée.
    image = ImageOps.exif_transpose(image)
    mode_recu = image.mode
    image = en_pleines_couleurs(image)
    image.thumbnail((COTE_COUVERTURE_MAX, COTE_COUVERTURE_MAX))
    contenu = BytesIO()
    # Le profil de couleur seul, sans exif ni xmp : sans lui une photo P3 ternit.
    # Pas en CMJN ou gris : le WebP passe en RGB, le profil ne décrirait plus les pixels.
    profil = image.info.get("icc_profile") if mode_recu in ("RGB", "RGBA", "P") else None
    image.save(contenu, "WEBP", quality=85, icc_profile=profil)
    return contenu.getvalue()


def preparer_couverture(fichier):
    """La couverture contrôlée sur son contenu, en WebP sous un nom tiré au hasard."""
    controler_la_taille(fichier)
    # `.image` est posé par le champ image de Django qui a lu le fichier avant nous.
    image = fichier.image
    if image.format not in FORMATS_COUVERTURE:
        raise CouvertureRefusee("format")
    largeur, hauteur = image.size
    if largeur * hauteur > PIXELS_COUVERTURE_MAX:
        raise CouvertureRefusee("trop_grande")
    try:
        contenu = reencoder_en_webp(fichier)
    # verify() ne décode pas : un JPEG tronqué ou un PNG piégé ne cassent qu'ici.
    except Exception:
        raise CouvertureRefusee("invalid_image")
    # Le nom reçu est jeté : nginx sert le type d'après l'extension, qui doit dire vrai.
    return ContentFile(contenu, name=f"{uuid4().hex}.webp")
