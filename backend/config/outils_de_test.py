"""Aides partagées par les tests de toutes les apps : comptes, jetons, lien de réinitialisation, courses."""

import re
import threading
import time
from unittest.mock import patch

from django.core import mail
from django.db import connection
from django.test import Client, TransactionTestCase
from django.urls import reverse
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import CustomUser

MOT_DE_PASSE = "MotDePasseValide123"


def compte(email="membre@example.com", password=MOT_DE_PASSE, **champs):
    """Un compte actif : seule l'inscription crée un compte inactif."""
    champs.setdefault("first_name", "M")
    champs.setdefault("last_name", "Embre")
    return CustomUser.objects.create_user(email=email, password=password, **champs)


def superutilisateur():
    """Le compte de l'admin ; ses pages s'ouvrent par force_login, l'API par porteur()."""
    return CustomUser.objects.create_superuser(
        email="admin@example.com", password=MOT_DE_PASSE, first_name="Ad", last_name="Min",
    )


def porteur(user):
    """En-tête JWT : seul JWTAuthentication est monté, ni session ni force_login ne passent."""
    return {"authorization": f"Bearer {AccessToken.for_user(user)}"}


def se_connecter(client, email, password=MOT_DE_PASSE):
    """POST de connexion ; la réponse, pour lire ses jetons ou son refus."""
    return client.post(
        reverse("login"), {"email": email, "password": password}, content_type="application/json"
    )


def rafraichir(client, refresh):
    """Rotation du refresh ; `str()` accepte un RefreshToken comme sa forme texte."""
    return client.post(
        reverse("login-refresh"), {"refresh": str(refresh)}, content_type="application/json"
    )


def supprimer_le_compte(user, password=MOT_DE_PASSE):
    """Le membre supprime son compte, sur une connexion à lui."""
    return Client().delete(
        reverse("account-delete"), {"password": password},
        content_type="application/json", headers=porteur(user),
    )


def lien_de_reinitialisation():
    """L'uid et le jeton du dernier email de réinitialisation envoyé."""
    lien = re.search(r"/reset-password\?uid=([^&]+)&token=(\S+)", mail.outbox[-1].body)
    return lien.group(1), lien.group(2)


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


class CourseTestCase(TransactionTestCase):
    """Deux requêtes menées de front sur de vraies connexions, donc de vrais verrous."""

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
