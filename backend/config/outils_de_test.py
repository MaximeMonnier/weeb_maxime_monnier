"""Aides partagées par les tests de toutes les apps : comptes, jetons, lien de réinitialisation."""

import re

from django.core import mail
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


def lien_de_reinitialisation():
    """L'uid et le jeton du dernier email de réinitialisation envoyé."""
    lien = re.search(r"/reset-password\?uid=([^&]+)&token=(\S+)", mail.outbox[-1].body)
    return lien.group(1), lien.group(2)
