"""Emails du compte : un envoi par fenêtre et par titulaire (une réinitialisation réussie rouvre le lien), jamais une erreur au client."""
import logging

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

logger = logging.getLogger(__name__)

# Sans borne, n'importe qui ferait recevoir à une adresse autant d'emails qu'il le veut :
# les quotas se comptent par adresse IP, pas par destinataire.
REGISTRATION_NOTICE_WINDOW = 60 * 60
# Plus courte : un membre qui n'a pas reçu son lien le redemande.
PASSWORD_RESET_LINK_WINDOW = 15 * 60
MAIL_RETRY_WINDOW = 60
LIEN_REINITIALISATION = "lien-reinitialisation"


def cle_de_borne(kind, user):
    # Clé sur l'id : le cache de production garde les clés expirées jusqu'à la purge du jour, l'email y survivrait au compte.
    return f"{kind}:{user.pk}"


def send_account_mail(user, kind, window, subject, message, failure):
    """Écrit au titulaire, un `kind` au plus par fenêtre ; un échec se journalise sous `failure`, sans lever."""
    cle = cle_de_borne(kind, user)
    if not cache.add(cle, True, window):
        return
    try:
        send_mail(
            subject=subject,
            message=message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
        )
    except Exception:
        # Fenêtre raccourcie, pas rouverte : le relais a pu livrer avant d'échouer, et un relais
        # en panne ne doit pas lever la borne.
        cache.set(cle, True, MAIL_RETRY_WINDOW)
        # Seul un compte existant atteint le SMTP : un 500 trahirait l'inscription.
        logger.exception(failure)


def send_password_reset_link(user):
    """Adresse à l'utilisateur un lien vers le front, portant son uid et son token."""
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    link = f"{settings.FRONTEND_URL}/reset-password?uid={uid}&token={token}"

    message = (
        "Bonjour,\n\n"
        "Vous avez demandé la réinitialisation de votre mot de passe.\n"
        "Choisissez-en un nouveau en suivant ce lien :\n\n"
        f"{link}\n\n"
        f"Ce lien est valable {settings.PASSWORD_RESET_TIMEOUT // 60} minutes, à usage unique, et devient caduc dès le mot de passe changé.\n"
        "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.\n"
    )

    send_account_mail(
        user,
        LIEN_REINITIALISATION,
        PASSWORD_RESET_LINK_WINDOW,
        "Weeb : réinitialisation de votre mot de passe",
        message,
        "Échec de l'envoi du lien de réinitialisation",
    )


def oublier_le_lien_envoye(user):
    """Lève la borne du lien de réinitialisation : le titulaire peut en redemander un."""
    cache.delete(cle_de_borne(LIEN_REINITIALISATION, user))


def send_registration_attempt_notice(user):
    """Prévient le titulaire qu'on a voulu créer un compte à son adresse, déjà inscrite."""
    if user.is_active:
        suite = (
            "Si c'est vous et que vous avez oublié votre mot de passe, choisissez-en un nouveau ici :\n\n"
            f"{settings.FRONTEND_URL}/forgot-password\n\n"
        )
    else:
        # La réinitialisation ignore les comptes inactifs : son lien n'enverrait rien.
        # Neutre : en attente de validation ou suspendu par l'équipe, le même texte vaut pour les deux.
        suite = (
            "Ce compte ne peut pas se connecter pour le moment. "
            "Si c'est vous, écrivez-nous depuis le formulaire de contact du site.\n\n"
        )

    message = (
        "Bonjour,\n\n"
        "Quelqu'un vient de demander la création d'un compte Weeb avec cette adresse, qui en a déjà un.\n"
        f"{suite}"
        "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre compte n'a pas changé.\n"
    )

    send_account_mail(
        user,
        "avis-inscription",
        REGISTRATION_NOTICE_WINDOW,
        "Weeb : tentative d'inscription",
        message,
        "Échec de l'envoi de l'avis de tentative d'inscription",
    )
