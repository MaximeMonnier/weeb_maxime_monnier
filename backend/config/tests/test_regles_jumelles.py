"""Chaque règle écrite au front et au serveur vaut la même chose des deux côtés."""

import math
import re

from django.conf import settings
from django.contrib.auth.password_validation import (
    MinimumLengthValidator,
    get_default_password_validators,
)
from django.test import SimpleTestCase
from rest_framework.permissions import IsAuthenticated
from rest_framework.throttling import ScopedRateThrottle

from accounts import urls as accounts_urls
from accounts.models import CustomUser
from accounts.validators import (
    MAX_PASSWORD_LENGTH,
    PasswordComplexityValidator,
    PasswordMaxLengthValidator,
)
from articles.models import LONGUEUR_CONTENU_MAX, LONGUEUR_CONTENU_MIN, Article
from articles.couverture import FORMATS_COUVERTURE, TAILLE_COUVERTURE_MAX
from articles.sitemaps import ArticlesSitemap
from articles.views import LONGUEUR_RECHERCHE_MAX
from comments.models import LONGUEUR_COMMENTAIRE_MAX, LONGUEUR_COMMENTAIRE_MIN
from config.settings import base
from contact.management.commands.purger_contacts import RETENTION
from contact.models import LONGUEUR_MESSAGE_MAX, LONGUEUR_MESSAGE_MIN, Contact

DEUX_JOURS = 2 * 24 * 3600


class ReglesJumellesTests(SimpleTestCase):
    """Chaque règle écrite au front et au serveur vaut la même chose des deux côtés."""

    API = "src/lib/api.ts"
    VALIDATION = "src/lib/validationRules.ts"
    COUVERTURE = "src/components/common/Blog/couverture.ts"
    TYPES_ARTICLE = "src/types/article.ts"

    def setUp(self):
        self.front = settings.BASE_DIR.parent / "frontend"
        if not self.front.is_dir():
            self.skipTest("frontend/ absent : image du backend seule.")

    def source(self, fichier):
        return (self.front / fichier).read_text(encoding="utf-8")

    def constante(self, fichier, nom):
        """Le texte de `const <nom> = <valeur>;`, exporté ou non."""
        trouve = re.search(rf"\bconst\s+{nom}\s*=\s*([^;]+);", self.source(fichier))
        self.assertIsNotNone(trouve, f"{nom} introuvable dans {fichier}")
        return trouve.group(1).strip()

    def entier(self, fichier, nom):
        """Une constante entière, ou un produit d'entiers (`5 * 1024 * 1024`)."""
        return math.prod(int(facteur) for facteur in self.constante(fichier, nom).split("*"))

    def test_le_minimum_d_un_texte_vaut_celui_de_l_article_et_du_message(self):
        minimum = self.entier(self.VALIDATION, "TEXTE_LONGUEUR_MIN")

        self.assertEqual(minimum, LONGUEUR_CONTENU_MIN)
        self.assertEqual(minimum, LONGUEUR_MESSAGE_MIN)

    def test_le_maximum_de_l_article_et_du_message(self):
        self.assertEqual(self.entier(self.VALIDATION, "CONTENU_LONGUEUR_MAX"), LONGUEUR_CONTENU_MAX)
        self.assertEqual(self.entier(self.VALIDATION, "MESSAGE_LONGUEUR_MAX"), LONGUEUR_MESSAGE_MAX)

    def test_la_borne_de_la_recherche(self):
        borne = self.entier("src/lib/recherche.ts", "RECHERCHE_LONGUEUR_MAX")

        self.assertEqual(borne, LONGUEUR_RECHERCHE_MAX)

    def test_les_longueurs_du_commentaire(self):
        self.assertEqual(
            self.entier(self.VALIDATION, "COMMENTAIRE_LONGUEUR_MIN"), LONGUEUR_COMMENTAIRE_MIN,
        )
        self.assertEqual(
            self.entier(self.VALIDATION, "COMMENTAIRE_LONGUEUR_MAX"), LONGUEUR_COMMENTAIRE_MAX,
        )

    def test_les_longueurs_du_mot_de_passe(self):
        validateur = next(
            v for v in get_default_password_validators() if isinstance(v, MinimumLengthValidator)
        )

        self.assertEqual(self.entier(self.VALIDATION, "PASSWORD_MIN_LENGTH"), validateur.min_length)
        self.assertEqual(
            self.entier(self.VALIDATION, "PASSWORD_MAX_LENGTH"), MAX_PASSWORD_LENGTH,
        )

    def test_les_longueurs_du_titre_et_des_noms(self):
        titre = self.entier(self.VALIDATION, "TITRE_LONGUEUR_MAX")
        nom = self.entier(self.VALIDATION, "NOM_LONGUEUR_MAX")

        self.assertEqual(titre, Article._meta.get_field("title").max_length)
        for modele, champs in (
            (Contact, ("first_name", "last_name", "subject")),
            (CustomUser, ("first_name", "last_name")),
        ):
            for champ in champs:
                with self.subTest(modele=modele.__name__, champ=champ):
                    self.assertEqual(nom, modele._meta.get_field(champ).max_length)

    def test_les_messages_du_mot_de_passe(self):
        """Le front rend le refus du serveur mot pour mot : le même texte, point final compris."""
        simple = self.constante(self.VALIDATION, "MOT_DE_PASSE_SIMPLE").strip('"')
        trop_long = self.constante(self.VALIDATION, "MOT_DE_PASSE_TROP_LONG").strip('"')

        self.assertEqual(simple, PasswordComplexityValidator.MESSAGE)
        self.assertEqual(trop_long, PasswordMaxLengthValidator.MESSAGE)

    def test_les_classes_de_complexite_du_mot_de_passe(self):
        classes = re.findall(r"\[[^\]]+\]", self.constante(self.VALIDATION, "COMPLEXITE"))

        self.assertEqual(classes, list(PasswordComplexityValidator.REQUIRED_CLASSES))

    def test_les_routes_auth_qui_gardent_le_jeton(self):
        """Une route fermée absente de la liste du front recevrait un 401 d'un jeton qu'il n'a pas joint."""
        gardees = re.findall(r'"(/auth/[^"]+)"', self.constante(self.API, "ROUTES_AUTH_PROTEGEES"))
        fermees = [
            "/auth/" + str(motif.pattern)
            for motif in accounts_urls.urlpatterns
            if IsAuthenticated in motif.callback.cls.permission_classes
        ]

        self.assertEqual(sorted(gardees), sorted(fermees))

    def test_la_page_de_confidentialite_annonce_la_duree_de_conservation(self):
        page = self.source("src/pages/Privacy.tsx")

        self.assertRegex(page, rf"\b{RETENTION.days}\s+jours\b")

    def test_la_page_de_confidentialite_annonce_la_duree_de_l_adresse_ip(self):
        """Un quota vit au plus sa période, puis attend la purge : leur somme doit tenir dans « deux jours »."""
        # Les réglages de test éteignent les taux : on lit ceux de base.
        taux = base.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"].values()
        periodes = [ScopedRateThrottle().parse_rate(taux_du_scope)[1] for taux_du_scope in taux]
        compose = (settings.BASE_DIR.parent / "compose.prod.yaml").read_text(encoding="utf-8")
        sommeil = int(re.search(r"sleep\s+(\d+)", compose).group(1))

        self.assertIn("python manage.py purger_quotas", compose)
        self.assertLessEqual(max(periodes) + sommeil, DEUX_JOURS)
        self.assertRegex(self.source("src/pages/Privacy.tsx"), r"deux\s+jours\s+au\s+plus")

    def test_la_page_de_confidentialite_compte_les_cles_du_stockage(self):
        ecritures = {}
        for chemin in (self.front / "src").rglob("*.ts*"):
            fichier = chemin.relative_to(self.front).as_posix()
            if ".test." in chemin.name or fichier.startswith("src/test/"):
                continue
            noms = re.findall(r"localStorage\.setItem\(\s*([^,]+),", self.source(fichier))
            if noms:
                ecritures[fichier] = {
                    (nom if nom.startswith('"') else self.constante(fichier, nom)).strip('"')
                    for nom in noms
                }

        self.assertEqual(
            ecritures,
            {
                "src/lib/tokens.ts": {"access", "refresh", "horloge_decalage"},
                "src/hooks/useTheme.ts": {"theme"},
            },
        )
        page = self.source("src/pages/Privacy.tsx")
        self.assertRegex(page, r"\btrois\s+choses\b")
        self.assertRegex(page, r"écart\s+d'horloge")

    def test_l_adresse_d_un_article(self):
        chemins = self.constante("src/lib/navigation.ts", "CHEMINS")
        forme = re.search(r"\barticle:[^`]*`([^`]+)`", chemins)
        self.assertIsNotNone(forme, "CHEMINS.article introuvable")

        self.assertEqual(
            forme.group(1).replace("${id}", "42"), ArticlesSitemap().location(Article(pk=42)),
        )

    def test_la_taille_de_la_couverture(self):
        taille = self.entier(self.COUVERTURE, "TAILLE_IMAGE_MAX")

        self.assertEqual(taille, TAILLE_COUVERTURE_MAX)

    def test_les_statuts_d_un_article(self):
        statuts = re.findall(r'"(\w+)"', self.constante(self.TYPES_ARTICLE, "STATUTS_ARTICLE"))

        self.assertEqual(statuts, Article.Statut.values)

    def test_les_formats_de_la_couverture(self):
        types = re.findall(r"image/(\w+)", self.constante(self.COUVERTURE, "TYPES_IMAGE"))

        # Le MPO est un JPEG que seul Pillow distingue : un navigateur l'envoie en image/jpeg.
        self.assertEqual({t.upper() for t in types}, FORMATS_COUVERTURE - {"MPO"})
