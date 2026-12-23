"""Un oui/non illisible arrête le démarrage au lieu de valoir « non »."""

import os
from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

from config.environnement import env_bool


def lu(valeur, default=False):
    """env_bool sous la valeur donnée."""
    with patch.dict(os.environ, {"REGLAGE_D_ESSAI": valeur}):
        return env_bool("REGLAGE_D_ESSAI", default)


class EnvBoolTests(SimpleTestCase):
    """Un oui/non illisible arrête le démarrage au lieu de valoir « non »."""

    def test_les_oui_et_les_non_sont_lus_sans_egard_a_la_casse(self):
        for valeur in ("1", "true", "YES", " on "):
            with self.subTest(valeur=valeur):
                self.assertIs(lu(valeur), True)
        for valeur in ("0", "false", "NO", " off "):
            with self.subTest(valeur=valeur):
                self.assertIs(lu(valeur, default=True), False)

    def test_absente_ou_vide_rend_le_defaut(self):
        for default in (True, False):
            with self.subTest(default=default):
                self.assertIs(lu("  ", default), default)
                with patch.dict(os.environ):
                    os.environ.pop("REGLAGE_D_ESSAI", None)
                    self.assertIs(env_bool("REGLAGE_D_ESSAI", default), default)

    def test_une_valeur_illisible_est_refusee(self):
        for valeur in ("oui", "non", "2"):
            with self.subTest(valeur=valeur):
                with self.assertRaisesRegex(ImproperlyConfigured, f"REGLAGE_D_ESSAI.*'{valeur}'"):
                    lu(valeur)
