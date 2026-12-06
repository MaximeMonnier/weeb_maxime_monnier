"""La configuration chargée, lue sur les loggers : assertLogs poserait son propre handler."""

import logging
import os
import runpy
from pathlib import Path
from unittest.mock import patch

from django.test import SimpleTestCase, override_settings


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
            journaux = runpy.run_path(Path(__file__).parent.parent / "settings" / "base.py")["LOGGING"]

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
