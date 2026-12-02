import threading
import time
from unittest.mock import patch

from django.contrib.auth.tokens import default_token_generator
from django.db import connection
from django.test import Client, TransactionTestCase
from django.urls import reverse
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

import accounts.views
from accounts.models import CustomUser
from config.outils_de_test import MOT_DE_PASSE, compte, rafraichir


def attendre_verrou_ou_fin(fil):
    """Rend la main quand `fil` a fini, ou quand une connexion attend un verrou de PostgreSQL."""
    limite = time.monotonic() + 10
    while fil.is_alive() and time.monotonic() < limite:
        with connection.cursor() as curseur:
            curseur.execute(
                "SELECT count(*) FROM pg_stat_activity"
                " WHERE datname = current_database() AND wait_event_type = 'Lock'"
            )
            if curseur.fetchone()[0]:
                return
        time.sleep(0.01)


class RotationConcurrenteTests(TransactionTestCase):
    """Une rotation concurrente d'une révocation n'émet pas de refresh qui lui survive."""

    PASSWORD = MOT_DE_PASSE
    NOUVEAU = "NouveauSecret456"

    def setUp(self):
        self.membre = compte(first_name="Martin")
        jetons = RefreshToken.for_user(self.membre)
        self.refresh, self.access = str(jetons), str(jetons.access_token)

    def changer(self):
        return Client().post(
            reverse("password-change"),
            {"current_password": self.PASSWORD, "new_password": self.NOUVEAU},
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.access}",
        )

    def reinitialiser(self):
        return Client().post(
            reverse("password-reset-confirm"),
            {
                "uid": urlsafe_base64_encode(force_bytes(self.membre.pk)),
                "token": default_token_generator.make_token(self.membre),
                "new_password": self.NOUVEAU,
            },
            content_type="application/json",
        )

    def course(self, premiere, seconde, cible, methode):
        """Suspend `premiere` dans `cible.methode` le temps de `seconde` ; rend les deux réponses."""
        en_pause, reprendre = threading.Event(), threading.Event()
        originale = getattr(cible, methode)
        reponses = {}

        def apres_pause(*args, **kwargs):
            en_pause.set()
            reprendre.wait(timeout=10)
            return originale(*args, **kwargs)

        def lancer(nom, action):
            def executer():
                try:
                    reponses[nom] = action()
                finally:
                    connection.close()
            fil = threading.Thread(target=executer)
            fil.start()
            return fil

        with patch.object(cible, methode, apres_pause):
            fil_premiere = lancer("premiere", premiere)
            self.assertTrue(en_pause.wait(timeout=10))
            fil_seconde = lancer("seconde", seconde)
            attendre_verrou_ou_fin(fil_seconde)
            reprendre.set()
            fil_premiere.join()
            fil_seconde.join()

        return reponses["premiere"], reponses["seconde"]

    def rotation_puis(self, revoquer):
        """La rotation suspendue juste avant d'inscrire son refresh neuf, la révocation lancée."""
        rotation, revocation = self.course(
            lambda: rafraichir(Client(), self.refresh), revoquer, RefreshToken, "outstand",
        )
        self.assertEqual(revocation.status_code, 200)
        self.assertEqual(rotation.status_code, 200)
        return rotation.json()["refresh"]

    def test_le_refresh_emis_pendant_un_changement_est_revoque(self):
        self.assertEqual(rafraichir(Client(), self.rotation_puis(self.changer)).status_code, 401)

    def test_le_refresh_emis_pendant_une_reinitialisation_est_revoque(self):
        self.assertEqual(rafraichir(Client(), self.rotation_puis(self.reinitialiser)).status_code, 401)

    def test_une_rotation_arrivee_pendant_le_changement_est_refusee(self):
        # Tombe si la liste noire est lue avant le verrou : la rotation émettrait un refresh survivant.
        revocation, rotation = self.course(
            self.changer, lambda: rafraichir(Client(), self.refresh),
            BlacklistedToken.objects, "bulk_create",
        )

        self.assertEqual(revocation.status_code, 200)
        self.assertEqual(rotation.status_code, 401)

    def test_deux_confirmations_du_meme_lien_n_en_valident_qu_une(self):
        # Tombe si le jeton est vérifié hors du verrou : les deux confirmations le trouveraient valable.
        premiere, seconde = self.course(
            self.reinitialiser, self.reinitialiser, accounts.views, "set_password_and_revoke",
        )

        self.assertEqual(sorted([premiere.status_code, seconde.status_code]), [200, 400])

    def test_deux_changements_concurrents_n_en_valident_qu_un(self):
        # Tombe si l'ancien mot de passe est vérifié hors du verrou : les deux le trouveraient bon.
        premier, second = self.course(
            self.changer, self.changer, accounts.views, "set_password_and_revoke",
        )

        self.assertEqual(premier.status_code, 200)
        self.assertEqual(second.status_code, 400)

    def supprimer(self):
        return Client().delete(
            reverse("account-delete"),
            {"password": self.PASSWORD},
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {self.access}",
        )

    def test_une_suppression_pendant_le_changement_est_refusee(self):
        # Tombe sans le verrou : l'ancien mot de passe supprimerait le compte en plein changement.
        changement, suppression = self.course(
            self.changer, self.supprimer, accounts.views, "set_password_and_revoke",
        )

        self.assertEqual(changement.status_code, 200)
        self.assertEqual(suppression.status_code, 400)

    def test_deux_suppressions_concurrentes_ne_rendent_pas_de_500(self):
        # Tombe si la relecture sous verrou exige la ligne : la seconde ne la trouverait plus.
        premiere, seconde = self.course(
            self.supprimer, self.supprimer, CustomUser, "delete",
        )

        self.assertEqual(premiere.status_code, 204)
        self.assertEqual(seconde.status_code, 401)

    def test_une_connexion_pendant_le_changement_est_refusee(self):
        # Tombe si login/ ne prend pas le verrou : elle lirait l'ancien hachage et son refresh survivrait.
        def se_connecter():
            return Client().post(
                reverse("login"),
                # En majuscules : le verrou doit trouver la même ligne que get_by_natural_key.
                {"email": self.membre.email.upper(), "password": self.PASSWORD},
                content_type="application/json",
            )

        changement, connexion = self.course(
            self.changer, se_connecter, BlacklistedToken.objects, "bulk_create",
        )

        self.assertEqual(changement.status_code, 200)
        self.assertEqual(connexion.status_code, 401)
