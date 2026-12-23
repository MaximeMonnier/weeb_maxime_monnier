"""Aides partagées par les tests de toutes les apps : comptes, jetons, lien de réinitialisation, historique, courses."""

import importlib
import re
import threading
import time
from unittest.mock import patch

from django.apps import apps as django_apps
from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.contenttypes.models import ContentType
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


def enregistrer_la_liste(client, modele, *lignes):
    """Envoie une liste modifiable de l'admin : un couple (pk, cases) par ligne, une case absente est décochée."""
    donnees = {
        "form-TOTAL_FORMS": str(len(lignes)), "form-INITIAL_FORMS": str(len(lignes)),
        "form-MIN_NUM_FORMS": "0", "form-MAX_NUM_FORMS": "1000", "_save": "",
    }
    for rang, (pk, cases) in enumerate(lignes):
        donnees[f"form-{rang}-id"] = str(pk)
        donnees.update({f"form-{rang}-{nom}": valeur for nom, valeur in cases.items()})
    adresse = reverse(f"admin:{modele._meta.app_label}_{modele._meta.model_name}_changelist")
    return client.post(adresse, donnees)


def changer_le_mot_de_passe_par_l_admin(client, identifiant, password):
    """Le formulaire « mot de passe » d'un compte ; `client` porte déjà la session d'un superutilisateur."""
    return client.post(
        # Nom figé par UserAdmin, quel que soit le modèle d'utilisateur.
        reverse("admin:auth_user_password_change", args=[identifiant]),
        {"usable_password": "true", "password1": password, "password2": password},
    )


def noter(user, modele, object_id, texte):
    """Une ligne d'historique de l'administration, telle que l'admin l'écrit après une action."""
    return LogEntry.objects.create(
        user=user, content_type=ContentType.objects.get_for_model(modele),
        object_id=str(object_id), object_repr=texte, action_flag=CHANGE,
    )


def textes_de_l_historique():
    """Les textes que l'historique de l'administration garde, toutes lignes confondues."""
    return set(LogEntry.objects.values_list("object_repr", flat=True))


def jouer_la_migration(module, fonction):
    """Exécute la fonction d'une migration de données sur la base de test ; `module` : « app.migrations.0003_nom »."""
    getattr(importlib.import_module(module), fonction)(django_apps, None)


def lien_de_reinitialisation():
    """L'uid et le jeton du dernier email de réinitialisation envoyé."""
    lien = re.search(r"/reset-password\?uid=([^&]+)&token=(\S+)", mail.outbox[-1].body)
    return lien.group(1), lien.group(2)


def attendre_verrou_ou_fin(fil, suspendu):
    """Rend la main quand `fil` a fini ou s'est suspendu, ou quand une connexion attend un verrou de PostgreSQL."""
    limite = time.monotonic() + 10
    while fil.is_alive() and not suspendu.is_set() and time.monotonic() < limite:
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
        """Suspend `premiere` dans `cible.methode` le temps de `seconde`, ou jusqu'à ce qu'elle y entre ; rend les deux réponses."""
        en_pause, seconde_en_pause, reprendre = threading.Event(), threading.Event(), threading.Event()
        originale = getattr(cible, methode)
        reponses = {}

        def apres_pause(*args, **kwargs):
            (seconde_en_pause if en_pause.is_set() else en_pause).set()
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
            attendre_verrou_ou_fin(fil_seconde, seconde_en_pause)
            reprendre.set()
            fil_premiere.join()
            fil_seconde.join()

        return reponses["premiere"], reponses["seconde"]
