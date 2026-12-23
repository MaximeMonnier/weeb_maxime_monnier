import copy
import importlib
import os
import sys
from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

from config.settings import base


ENVIRONNEMENT_DE_PRODUCTION = {
    "DJANGO_SECRET_KEY": "cle-factice",
    "DJANGO_ALLOWED_HOSTS": "weeb.example,127.0.0.1",
    "DEFAULT_FROM_EMAIL": "no-reply@weeb.example",
    "DJANGO_ADMINS": "equipe@weeb.example",
    "DJANGO_BEHIND_PROXY": "1",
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

    def test_la_production_croit_un_seul_proxy(self):
        reglages = reglages_de_production()

        self.assertEqual(reglages.REST_FRAMEWORK["NUM_PROXIES"], 1)
        self.assertEqual(reglages.SECURE_PROXY_SSL_HEADER, ("HTTP_X_FORWARDED_PROTO", "https"))

    def test_sans_proxy_declare_le_demarrage_est_refuse(self):
        for valeur in ("0", ""):
            with self.subTest(valeur=valeur):
                with self.assertRaisesMessage(ImproperlyConfigured, "DJANGO_BEHIND_PROXY"):
                    reglages_de_production(DJANGO_BEHIND_PROXY=valeur)

    def test_le_chiffrement_des_emails_ne_se_perd_pas_en_silence(self):
        self.assertIs(reglages_de_production(EMAIL_USE_TLS="").EMAIL_USE_TLS, True)
        with self.assertRaisesMessage(ImproperlyConfigured, "EMAIL_USE_TLS"):
            reglages_de_production(EMAIL_USE_TLS="oui")

    def test_base_reste_intacte_apres_rechargement(self):
        # patch.dict : un rechargement antérieur a pu salir base, et la restaure en sortie.
        with patch.dict(base.REST_FRAMEWORK):
            base.REST_FRAMEWORK.pop("NUM_PROXIES", None)
            avant = copy.deepcopy(base.REST_FRAMEWORK)

            reglages_de_production()

            self.assertEqual(base.REST_FRAMEWORK, avant)

    def test_debug_reste_faux_meme_demande(self):
        self.assertFalse(reglages_de_production(DJANGO_DEBUG="1").DEBUG)

    def test_sans_l_hote_de_la_sonde_le_demarrage_est_refuse(self):
        for hotes in ("", "weeb.example"):
            with self.subTest(hotes=hotes):
                with self.assertRaisesRegex(ImproperlyConfigured, r"DJANGO_ALLOWED_HOSTS.*127\.0\.0\.1"):
                    reglages_de_production(DJANGO_ALLOWED_HOSTS=hotes)

    def test_sans_destinataire_des_500_le_demarrage_est_refuse(self):
        with self.assertRaisesMessage(ImproperlyConfigured, "DJANGO_ADMINS"):
            reglages_de_production(DJANGO_ADMINS="")

    def test_sans_expediteur_le_demarrage_est_refuse(self):
        with self.assertRaisesMessage(ImproperlyConfigured, "DEFAULT_FROM_EMAIL"):
            reglages_de_production(DEFAULT_FROM_EMAIL="")

    def test_le_rapport_des_500_part_de_l_expediteur(self):
        self.assertEqual(reglages_de_production().SERVER_EMAIL, "no-reply@weeb.example")
