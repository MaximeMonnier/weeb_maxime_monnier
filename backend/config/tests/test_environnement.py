import os
import runpy
from pathlib import Path
from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

from config.environnement import env_bool, env_int, env_taux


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


class EnvIntTests(SimpleTestCase):
    def test_un_nombre_illisible_est_refuse(self):
        with patch.dict(os.environ, {"REGLAGE_D_ESSAI": "dix"}):
            with self.assertRaisesRegex(ImproperlyConfigured, "REGLAGE_D_ESSAI.*'dix'"):
                env_int("REGLAGE_D_ESSAI", 10)


class EnvTauxTests(SimpleTestCase):
    """Un quota illisible arrête le démarrage : DRF ne le lirait qu'à la requête, en 500."""

    def test_un_quota_est_rendu_tel_quel(self):
        for valeur in ("5/min", "20/hour", "3/d"):
            with self.subTest(valeur=valeur), patch.dict(os.environ, {"REGLAGE_D_ESSAI": valeur}):
                self.assertEqual(env_taux("REGLAGE_D_ESSAI", "1/s"), valeur)

    def test_un_quota_illisible_est_refuse(self):
        for valeur in ("5", "5 par minute", "5/jour", "cinq/min", "5/m/s"):
            with self.subTest(valeur=valeur), patch.dict(os.environ, {"REGLAGE_D_ESSAI": valeur}):
                with self.assertRaisesRegex(ImproperlyConfigured, f"REGLAGE_D_ESSAI.*'{valeur}'"):
                    env_taux("REGLAGE_D_ESSAI", "1/s")

    def test_chaque_quota_de_l_api_est_controle(self):
        base = Path(__file__).parent.parent / "settings" / "base.py"
        for scope in runpy.run_path(base)["REST_FRAMEWORK"]["DEFAULT_THROTTLE_RATES"]:
            variable = f"THROTTLE_{scope.upper()}"
            with self.subTest(variable=variable), patch.dict(os.environ, {variable: "5 par minute"}):
                with self.assertRaisesMessage(ImproperlyConfigured, variable):
                    runpy.run_path(base)
