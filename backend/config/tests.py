"""Tests transversaux : santé, journaux, rapport des 500, droits de chaque profil et quotas de l'API."""

import copy
import importlib
import logging
import math
import os
import re
import runpy
import sys
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth.password_validation import (
    MinimumLengthValidator,
    get_default_password_validators,
)
from django.core import mail
from django.core.exceptions import ImproperlyConfigured
from django.db import DatabaseError, IntegrityError
from django.test import Client, SimpleTestCase, TestCase, override_settings
from django.urls import URLResolver, get_resolver, resolve, reverse
from rest_framework_simplejwt.tokens import AccessToken

from accounts.serializers import MAX_PASSWORD_LENGTH
from accounts.views import PasswordChangeView
from articles.models import LONGUEUR_CONTENU_MAX, LONGUEUR_CONTENU_MIN, Article
from articles.couverture import FORMATS_COUVERTURE, TAILLE_COUVERTURE_MAX
from articles.views import ArticleViewSet
from comments.models import LONGUEUR_COMMENTAIRE_MAX, LONGUEUR_COMMENTAIRE_MIN, Comment
from contact.management.commands.purger_contacts import RETENTION
from contact.models import LONGUEUR_MESSAGE_MAX, LONGUEUR_MESSAGE_MIN

from .outils_de_test import MOT_DE_PASSE, compte, porteur
from .settings import base


class HealthTests(TestCase):
    """Les trois garanties que le HEALTHCHECK du Dockerfile suppose sans les vérifier."""

    def test_repond_200_sans_jeton(self):
        response = self.client.get(reverse("health"))

        self.assertEqual(response.status_code, 200)

    def test_ne_coute_qu_une_requete(self):
        # La sonde passe toutes les cinq secondes : chaque requête se paie à chaque passage.
        with self.assertNumQueries(1):
            self.client.get(reverse("health"))

    def test_repond_503_quand_la_base_leve(self):
        with patch("config.views.connection.cursor", side_effect=DatabaseError("hors service")):
            response = self.client.get(reverse("health"))

        self.assertEqual(response.status_code, 503)


class JournauxTests(SimpleTestCase):
    """La configuration chargée, lue sur les loggers : assertLogs poserait son propre handler."""

    def console_racine(self):
        consoles = [h for h in logging.getLogger().handlers if type(h) is logging.StreamHandler]
        self.assertEqual(len(consoles), 1)
        return consoles[0]

    def test_le_journal_racine_ecrit_heure_niveau_et_nom(self):
        console = self.console_racine()
        ligne = logging.makeLogRecord(
            {"name": "accounts.views", "levelno": logging.ERROR, "levelname": "ERROR", "msg": "panne"}
        )

        sortie = console.format(ligne)

        self.assertTrue(console.formatter.usesTime())
        self.assertIn(ligne.asctime, sortie)
        self.assertIn("ERROR accounts.views panne", sortie)

    def test_le_niveau_lu_vaut_pour_la_racine_et_le_handler(self):
        # base.py relu à part : test.py surcharge le niveau du handler de la suite.
        with patch.dict(os.environ, {"DJANGO_LOG_LEVEL": "error"}):
            journaux = runpy.run_path(Path(__file__).parent / "settings" / "base.py")["LOGGING"]

        self.assertEqual(journaux["root"]["level"], "ERROR")
        self.assertEqual(journaux["handlers"]["console"]["level"], "ERROR")

    def test_le_logger_django_garde_mail_admins(self):
        classes = [type(h).__name__ for h in logging.getLogger("django").handlers]

        self.assertIn("AdminEmailHandler", classes)

    def test_une_ligne_de_django_ne_sort_qu_une_fois_en_debug(self):
        console = self.console_racine()
        de_django = logging.makeLogRecord({"name": "django.request"})
        du_projet = logging.makeLogRecord({"name": "accounts.views"})

        with override_settings(DEBUG=True):
            self.assertFalse(console.filter(de_django))
            self.assertTrue(console.filter(du_projet))
        with override_settings(DEBUG=False):
            self.assertTrue(console.filter(de_django))


ENVIRONNEMENT_DE_PRODUCTION = {
    "DJANGO_SECRET_KEY": "cle-factice",
    "DJANGO_ALLOWED_HOSTS": "weeb.example",
    "DJANGO_ADMINS": "equipe@weeb.example",
    "DJANGO_BEHIND_PROXY": "0",
    "EMAIL_HOST": "smtp.weeb.example",
    "FRONTEND_URL": "https://weeb.example",
    "POSTGRES_DB": "weeb",
    "POSTGRES_USER": "weeb",
    "POSTGRES_PASSWORD": "factice",
}


def reglages_de_production(**variables):
    """production.py rechargé sous un environnement factice, sans toucher aux réglages actifs."""
    with patch.dict(os.environ, {**ENVIRONNEMENT_DE_PRODUCTION, **variables}):
        sys.modules.pop("config.settings.production", None)
        return importlib.import_module("config.settings.production")


class ReglagesDeProductionTests(SimpleTestCase):
    """Le correctif des quotas et les refus de démarrage tombent avec leur réglage."""

    def test_num_proxies_suit_la_presence_du_proxy(self):
        self.assertEqual(reglages_de_production(DJANGO_BEHIND_PROXY="1").REST_FRAMEWORK["NUM_PROXIES"], 1)
        self.assertEqual(reglages_de_production(DJANGO_BEHIND_PROXY="0").REST_FRAMEWORK["NUM_PROXIES"], 0)

    def test_base_reste_intacte_apres_rechargement(self):
        # patch.dict : un rechargement antérieur a pu salir base, et la restaure en sortie.
        with patch.dict(base.REST_FRAMEWORK):
            base.REST_FRAMEWORK.pop("NUM_PROXIES", None)
            avant = copy.deepcopy(base.REST_FRAMEWORK)

            reglages_de_production(DJANGO_BEHIND_PROXY="1")

            self.assertEqual(base.REST_FRAMEWORK, avant)

    def test_l_en_tete_https_n_est_cru_que_derriere_le_proxy(self):
        self.assertEqual(
            reglages_de_production(DJANGO_BEHIND_PROXY="1").SECURE_PROXY_SSL_HEADER,
            ("HTTP_X_FORWARDED_PROTO", "https"),
        )
        self.assertFalse(hasattr(reglages_de_production(), "SECURE_PROXY_SSL_HEADER"))

    def test_debug_reste_faux_meme_demande(self):
        self.assertFalse(reglages_de_production(DJANGO_DEBUG="1").DEBUG)

    def test_sans_hote_le_demarrage_est_refuse(self):
        with self.assertRaisesMessage(ImproperlyConfigured, "DJANGO_ALLOWED_HOSTS"):
            reglages_de_production(DJANGO_ALLOWED_HOSTS="")

    def test_sans_destinataire_des_500_le_demarrage_est_refuse(self):
        with self.assertRaisesMessage(ImproperlyConfigured, "DJANGO_ADMINS"):
            reglages_de_production(DJANGO_ADMINS="")


@override_settings(ADMINS=["equipe@weeb.local"])
class RapportDErreurTests(TestCase):
    """Le rapport d'une 500 part aux ADMINS sans mot de passe, jeton, email du compte, IP ni Referer."""

    def test_une_500_envoie_un_seul_rapport_sans_donnee_personnelle(self):
        membre = compte("membre@weeb.local")
        jeton = str(AccessToken.for_user(membre))
        mots_de_passe = {"current_password": MOT_DE_PASSE, "new_password": "NouveauSecret456"}
        en_tetes = {
            "REMOTE_ADDR": "198.51.100.9",
            "HTTP_X_REAL_IP": "203.0.113.8",
            "HTTP_X_FORWARDED_FOR": "203.0.113.7",
            "HTTP_REFERER": "https://weeb.example/reset-password?uid=MQ&token=jeton-encore-valable",
        }
        # Sinon le client relance l'exception au test, avant tout envoi.
        client = Client(raise_request_exception=False)

        with patch.object(PasswordChangeView, "post", side_effect=RuntimeError("panne simulée")):
            response = client.post(
                reverse("password-change"),
                urlencode(mots_de_passe),
                content_type="application/x-www-form-urlencoded",
                HTTP_AUTHORIZATION=f"Bearer {jeton}",
                **en_tetes,
            )

        self.assertEqual(response.status_code, 500)
        self.assertEqual(len(mail.outbox), 1)
        rapport = mail.outbox[0]
        self.assertEqual(rapport.to, ["equipe@weeb.local"])
        self.assertEqual(rapport.alternatives, [])
        # Les clés restent : le rapport a bien lu le corps et les en-têtes qu'il masque.
        for cle in [*mots_de_passe, *en_tetes]:
            self.assertIn(cle, rapport.body)
        for fuite in [*mots_de_passe.values(), *en_tetes.values(), jeton, membre.email]:
            self.assertNotIn(fuite, rapport.body)

    def test_les_parametres_get_et_le_message_sql_sont_masques(self):
        message = "Key (email)=(fuite@example.com) already exists."
        erreur_sql = IntegrityError(message)
        erreur_sql.__cause__ = Exception(f"DETAIL: {message}")
        # L'erreur SQL enfouie sous une autre : sa cause sort par les cadres, pas par la valeur.
        erreur_enfouie = RuntimeError("panne simulée")
        erreur_enfouie.__cause__ = erreur_sql
        # Adresse écrite en clair : un dictionnaire serait encodé en `fuite%40example.com`.
        adresse = reverse("article-list") + "?email=fuite@example.com"
        client = Client(raise_request_exception=False)

        for erreur, valeur in [(erreur_sql, "IntegrityError"), (erreur_enfouie, "panne simulée")]:
            with self.subTest(erreur=valeur):
                mail.outbox.clear()
                with patch.object(ArticleViewSet, "list", side_effect=erreur):
                    response = client.get(adresse, RAW_URI=adresse)

                self.assertEqual(response.status_code, 500)
                rapport = mail.outbox[0].body
                self.assertIn("email = '********************'", rapport)
                self.assertIn(f"Exception Value: {valeur}", rapport)
                self.assertNotIn("fuite@example.com", rapport)


PUBLIC, CONNECTE, AUTEUR = "public", "connecté", "auteur"

# Le tableau du rapport technique, § « Gestion des permissions » : une route ajoutée sans sa ligne ici fait tomber un test.
MATRICE = [
    ("post", "register", PUBLIC),
    ("post", "login", PUBLIC),
    ("post", "login-refresh", PUBLIC),
    ("post", "logout", PUBLIC),
    ("post", "password-reset", PUBLIC),
    ("post", "password-reset-confirm", PUBLIC),
    ("post", "password-change", CONNECTE),
    ("delete", "account-delete", CONNECTE),
    ("get", "article-list", PUBLIC),
    ("post", "article-list", CONNECTE),
    ("get", "article-mine", CONNECTE),
    ("get", "article-detail", PUBLIC),
    ("put", "article-detail", AUTEUR),
    ("patch", "article-detail", AUTEUR),
    ("delete", "article-detail", AUTEUR),
    ("get", "article-comments", PUBLIC),
    ("post", "article-comments", CONNECTE),
    ("patch", "comment-detail", AUTEUR),
    ("get", "category-list", PUBLIC),
    ("post", "contact", PUBLIC),
    ("get", "api-root", CONNECTE),
]


def noms_des_routes_de_l_api(motifs=None, prefixe=""):
    """Le nom de chaque route montée sous api/, lu dans le routage réel."""
    for motif in get_resolver().url_patterns if motifs is None else motifs:
        chemin = prefixe + str(motif.pattern)
        if isinstance(motif, URLResolver):
            yield from noms_des_routes_de_l_api(motif.url_patterns, chemin)
        elif chemin.startswith("api/"):
            yield motif.name


class ControleDAccesTests(TestCase):
    """Visiteur, inscrit non validé, membre validé et auteur, sur chaque route de l'API."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")
        self.membre = compte("membre@example.com")
        # Un compte en attente n'a pas de jeton : celui-ci date d'avant sa suspension par l'admin.
        non_valide = compte("attente@example.com")
        self.porteur_non_valide = porteur(non_valide)
        non_valide.is_active = False
        non_valide.save()

    def appeler(self, methode, nom, en_tetes=None):
        # Un article neuf à chaque appel : un DELETE passé ne change pas le code du suivant.
        if nom in ("article-detail", "article-comments"):
            article = Article.objects.create(title="T", content="C", author=self.auteur)
            url = reverse(nom, args=[article.pk])
        elif nom == "comment-detail":
            # Écrit par le membre sous l'article de l'auteur : bien qu'auteur du commentaire, il ne peut pas le masquer.
            article = Article.objects.create(title="T", content="C", author=self.auteur)
            commentaire = Comment.objects.create(article=article, author=self.membre, content="Bravo.")
            url = reverse(nom, args=[commentaire.pk])
        else:
            url = reverse(nom)
        # Corps vide exprès : un 400 dit que la permission a laissé passer.
        return getattr(self.client, methode)(
            url, {}, content_type="application/json", headers=en_tetes
        )

    def verifier(self, en_tetes, ouvertes, code_refus=None):
        for methode, nom, acces in MATRICE:
            with self.subTest(methode=methode, route=nom, acces=acces):
                code = self.appeler(methode, nom, en_tetes).status_code
                if acces in ouvertes:
                    self.assertNotIn(code, (401, 403))
                else:
                    self.assertEqual(code, code_refus)

    def test_chaque_route_de_l_api_figure_dans_la_matrice(self):
        self.assertEqual(set(noms_des_routes_de_l_api()), {nom for _, nom, _ in MATRICE})

    def test_le_visiteur_n_ouvre_que_les_routes_publiques(self):
        self.verifier(None, ouvertes={PUBLIC}, code_refus=401)

    def test_l_inscrit_non_valide_n_ouvre_aucune_route_protegee(self):
        # Sans jeton il est un visiteur : ses routes publiques sont celles du test précédent.
        for methode, nom, acces in MATRICE:
            if acces != PUBLIC:
                with self.subTest(methode=methode, route=nom):
                    code = self.appeler(methode, nom, self.porteur_non_valide).status_code
                    self.assertEqual(code, 401)

    def test_le_membre_valide_ouvre_tout_sauf_l_article_d_un_autre(self):
        self.verifier(porteur(self.membre), ouvertes={PUBLIC, CONNECTE}, code_refus=403)

    def test_l_auteur_ouvre_toutes_les_routes(self):
        self.verifier(porteur(self.auteur), ouvertes={PUBLIC, CONNECTE, AUTEUR})


class ThrottleScopeTests(SimpleTestCase):
    """Chaque endpoint sous quota porte son scope, et chaque scope a son taux."""

    def test_chaque_endpoint_sous_quota_porte_son_scope(self):
        taux = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
        # Les arguments ne servent qu'à reverse() : resolve() n'interroge pas la base.
        for nom_de_route, (scope, args) in {
            "login": ("login", []),
            "register": ("register", []),
            "password-reset": ("password_reset", []),
            "password-reset-confirm": ("password_reset_confirm", []),
            "password-change": ("password_change", []),
            "account-delete": ("account_delete", []),
            "contact": ("contact", []),
            "article-list": ("article_write", []),
            "article-comments": ("comment_write", [1]),
        }.items():
            with self.subTest(route=nom_de_route):
                vue = resolve(reverse(nom_de_route, args=args)).func
                self.assertEqual(getattr(vue.cls, "throttle_scope", None), scope)
                # Un scope sans taux fait répondre 500 : une clé renommée dans base.py se voit ici.
                self.assertIn(scope, taux)


class ReglesJumellesTests(SimpleTestCase):
    """Chaque règle écrite au front et au serveur vaut la même chose des deux côtés."""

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

    def test_la_page_de_confidentialite_annonce_la_duree_de_conservation(self):
        page = self.source("src/pages/Privacy.tsx")

        self.assertRegex(page, rf"\b{RETENTION.days}\s+jours\b")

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
