from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import (
    PasswordField, TokenObtainPairSerializer, TokenRefreshSerializer,
)
from rest_framework_simplejwt.settings import api_settings

from django.db import transaction

from .models import CustomUser
from .validators import MAX_PASSWORD_LENGTH, validate_password_strength


class AuteurPublicField(serializers.CharField):
    """Le nom public de l'auteur, seule identité publiée : jamais son email (/privacy)."""

    def __init__(self, **kwargs):
        super().__init__(source="author.public_name", read_only=True, **kwargs)


class RegisterSerializer(serializers.ModelSerializer):
    """Valide les données d'inscription et crée l'utilisateur (mot de passe hashé, compte inactif)."""

    # Espaces gardés, comme l'admin : un mot de passe posé là doit ouvrir la connexion ici.
    password = serializers.CharField(
        write_only=True, max_length=MAX_PASSWORD_LENGTH, trim_whitespace=False,
    )

    class Meta:
        model = CustomUser
        fields = ("email", "first_name", "last_name", "password")
        # Sans UniqueValidator : son 400 nommerait l'adresse déjà inscrite, la vue répond pareil.
        extra_kwargs = {"email": {"validators": []}}

    def validate_email(self, value):
        return CustomUser.objects.normalize_email(value)

    def validate(self, attrs):
        """Vérifie le mot de passe contre AUTH_PASSWORD_VALIDATORS, l'identité en main."""
        # Instance non enregistrée, pour le validateur de similarité (email, nom).
        user = CustomUser(
            email=attrs["email"], first_name=attrs["first_name"], last_name=attrs["last_name"],
        )
        validate_password_strength(attrs["password"], "password", user=user)
        return attrs

    def create(self, validated_data):
        # is_active dès l'appel : désactivé après coup, le compte serait ouvert entre INSERT et UPDATE.
        return CustomUser.objects.create_user(**validated_data, is_active=False)

class PasswordResetRequestSerializer(serializers.Serializer):
    """Demande de réinitialisation : l'email seul."""
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Confirmation de réinitialisation : uid, token et nouveau mot de passe."""
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(
        write_only=True, max_length=MAX_PASSWORD_LENGTH, trim_whitespace=False,
    )

    def validate(self, attrs):
        """Vérifie le mot de passe contre AUTH_PASSWORD_VALIDATORS, sans connaître le titulaire."""
        # Sans user : l'uid ne se décode que dans la vue, la similarité reste muette.
        validate_password_strength(attrs["new_password"], "new_password")
        return attrs


def membre_sous_verrou(user):
    """Relit et verrouille le compte connecté ; 401 s'il a été supprimé ou désactivé depuis l'authentification."""
    membre = CustomUser.objects.verrouiller(pk=user.pk, is_active=True)
    if membre is None:
        # 401 comme RefreshSerializer, et non un 500.
        raise AuthenticationFailed("Ce compte n'est plus actif.", code="no_active_account")
    return membre


def verifier_mot_de_passe_du_membre(serializer, value, message):
    """Refuse en 400 le mot de passe redonné qui n'est pas celui du membre, relu sous verrou."""
    # Hachage relu : celui de request.user date d'avant un changement concurrent. Hors transaction, lève.
    membre = membre_sous_verrou(serializer.context["request"].user)
    # 400 et non 401 : apiFetch prendrait un 401 pour un jeton périmé et le renouvellerait.
    if not membre.check_password(value):
        raise serializers.ValidationError(message)
    return value


class PasswordChangeSerializer(serializers.Serializer):
    """Valide le changement : le mot de passe actuel d'abord, la robustesse du nouveau ensuite."""
    current_password = serializers.CharField(
        write_only=True, max_length=MAX_PASSWORD_LENGTH, trim_whitespace=False,
    )
    new_password = serializers.CharField(
        write_only=True, max_length=MAX_PASSWORD_LENGTH, trim_whitespace=False,
    )

    def validate_current_password(self, value):
        return verifier_mot_de_passe_du_membre(self, value, "Le mot de passe actuel est incorrect.")

    def validate(self, attrs):
        """Vérifie le nouveau mot de passe contre AUTH_PASSWORD_VALIDATORS, le titulaire en main."""
        validate_password_strength(
            attrs["new_password"], "new_password", user=self.context["request"].user,
        )
        return attrs


class AccountDeleteSerializer(serializers.Serializer):
    """Valide la suppression du compte : le mot de passe redonné, et rien d'autre."""
    password = serializers.CharField(
        write_only=True, max_length=MAX_PASSWORD_LENGTH, trim_whitespace=False,
    )

    def validate_password(self, value):
        return verifier_mot_de_passe_du_membre(self, value, "Le mot de passe est incorrect.")


class LoginSerializer(TokenObtainPairSerializer):
    """Délivre les jetons sous le verrou du compte, le mot de passe borné comme partout ailleurs."""

    def __init__(self, *args, **kwargs):
        # simplejwt crée ses champs dans __init__ : un attribut de classe serait écrasé.
        super().__init__(*args, **kwargs)
        self.fields["password"] = PasswordField(
            max_length=MAX_PASSWORD_LENGTH, trim_whitespace=False,
        )

    def validate(self, attrs):
        with transaction.atomic():
            # Pris avant l'authentification, un anonyme le tient le temps d'un hachage : le quota `login` le borne.
            CustomUser.objects.verrouiller(
                email=CustomUser.objects.normalize_email(attrs.get(self.username_field, ""))
            )
            return super().validate(attrs)


class RefreshSerializer(TokenRefreshSerializer):
    """Renouvelle les jetons, et refuse en 401 un compte supprimé comme un compte désactivé."""

    def validate(self, attrs):
        user_id = self.token_class(attrs["refresh"]).payload.get(api_settings.USER_ID_CLAIM)
        with transaction.atomic():
            # Verrou avant que super() lise la liste noire : sinon une révocation en cours passerait.
            CustomUser.objects.verrouiller(**{api_settings.USER_ID_FIELD: user_id})
            # simplejwt n'intercepte pas l'absence du titulaire : apiFetch prendrait son 500 pour une panne.
            try:
                return super().validate(attrs)
            except CustomUser.DoesNotExist:
                raise AuthenticationFailed(
                    self.error_messages["no_active_account"], "no_active_account"
                )
