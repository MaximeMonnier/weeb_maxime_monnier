import importlib
from io import StringIO

from django.apps import apps as django_apps
from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.contenttypes.models import ContentType
from django.core.cache import caches
from django.core.management import call_command
from django.db import connection
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken

from config.outils_de_test import compte, superutilisateur, supprimer_le_compte

from ..models import CustomUser


class HistoriqueDesComptesSupprimesTests(TestCase):
    """L'email d'un compte supprimé ne reste pas dans l'historique de l'administration."""

    def setUp(self):
        self.admin = superutilisateur()

    def noter(self, modele, object_id, texte):
        """Une ligne d'historique, telle que l'admin l'écrit après une action."""
        return LogEntry.objects.create(
            user=self.admin, content_type=ContentType.objects.get_for_model(modele),
            object_id=str(object_id), object_repr=texte, action_flag=CHANGE,
        )

    def noter_le_compte_et_son_jeton(self, membre):
        self.noter(CustomUser, membre.pk, membre.email)
        self.noter(BlacklistedToken, 1, f"Blacklisted token for {membre.email}")

    def textes(self):
        return set(LogEntry.objects.values_list("object_repr", flat=True))

    def test_historique_efface_a_la_suppression_par_le_membre(self):
        membre = compte("jean@x.fr")
        self.noter_le_compte_et_son_jeton(membre)

        reponse = supprimer_le_compte(membre)

        self.assertEqual(reponse.status_code, 204)
        self.assertFalse(any("jean@x.fr" in texte for texte in self.textes()))

    def test_historique_efface_a_la_suppression_par_l_admin(self):
        membre = compte("jean@x.fr")
        self.noter_le_compte_et_son_jeton(membre)
        self.client.force_login(self.admin)

        reponse = self.client.post(
            reverse("admin:accounts_customuser_delete", args=[membre.pk]), {"post": "yes"},
        )

        self.assertEqual(reponse.status_code, 302)
        # L'admin note sa propre suppression avant de l'exécuter : le signal l'efface aussi.
        self.assertFalse(any("jean@x.fr" in texte for texte in self.textes()))

    def test_historique_efface_a_la_suppression_en_groupe(self):
        premier, second = compte("jean@x.fr"), compte("anne@x.fr")
        for membre in (premier, second):
            self.noter_le_compte_et_son_jeton(membre)
        self.client.force_login(self.admin)

        reponse = self.client.post(
            reverse("admin:accounts_customuser_changelist"),
            {
                "action": "delete_selected", "post": "yes",
                "_selected_action": [premier.pk, second.pk],
            },
        )

        self.assertEqual(reponse.status_code, 302)
        self.assertFalse(CustomUser.objects.filter(email__in=["jean@x.fr", "anne@x.fr"]).exists())
        self.assertFalse(any(
            email in texte for texte in self.textes() for email in ("jean@x.fr", "anne@x.fr")
        ))

    def test_un_email_voisin_garde_ses_lignes(self):
        """Un email qui finit de la même façon n'est pas celui du compte supprimé."""
        voisin = compte("mjean@x.fr")
        self.noter_le_compte_et_son_jeton(voisin)
        supprime = compte("jean@x.fr")

        supprime.delete()

        self.assertIn("mjean@x.fr", self.textes())
        self.assertIn("Blacklisted token for mjean@x.fr", self.textes())

    def test_historique_des_comptes_deja_supprimes_efface_par_la_migration(self):
        garde = compte("garde@x.fr")
        self.noter_le_compte_et_son_jeton(garde)
        # Des lignes d'avant le signal : leur compte n'existe plus.
        self.noter(CustomUser, 987654, "ancien@x.fr")
        self.noter(BlacklistedToken, 2, "Blacklisted token for ancien@x.fr")
        migration = importlib.import_module("accounts.migrations.0003_historique_des_comptes_supprimes")

        migration.effacer_l_historique_des_comptes_supprimes(django_apps, None)

        self.assertEqual(
            self.textes(), {"garde@x.fr", "Blacklisted token for garde@x.fr"},
        )


TABLE = "cache_quotas_test"
CACHE_EN_BASE = {
    "default": {"BACKEND": "django.core.cache.backends.db.DatabaseCache", "LOCATION": TABLE},
}


class PurgerQuotasTests(TestCase):
    """La commande purger_quotas efface les compteurs expirés, adresses IP comprises, et laisse les autres."""

    def purger(self):
        sortie = StringIO()
        call_command("purger_quotas", stdout=sortie)
        return sortie.getvalue()

    def test_purger_quotas_efface_les_expires_et_garde_les_autres(self):
        with override_settings(CACHES=CACHE_EN_BASE):
            call_command("createcachetable")
            caches["default"].set("expire", 1, timeout=-1)
            caches["default"].set("en_cours", 2, timeout=3600)
            caches["default"].set("sans_fin", 3, timeout=None)

            sortie = self.purger()

            with connection.cursor() as curseur:
                curseur.execute(f"SELECT cache_key FROM {TABLE}")
                cles = {ligne[0] for ligne in curseur.fetchall()}
        self.assertEqual(cles, {":1:en_cours", ":1:sans_fin"})
        self.assertRegex(sortie, r"\b1 quota\(s\)")

    def test_purger_quotas_ne_fait_rien_hors_cache_en_base(self):
        """Le cache en mémoire du développement et des tests : aucune table, aucune erreur."""
        sortie = self.purger()

        self.assertIn("pas en base", sortie)
