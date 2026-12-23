from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from django.contrib.auth.hashers import make_password
from django.db import IntegrityError, transaction
from django.contrib.auth.tokens import default_token_generator
from django.utils.http import urlsafe_base64_decode
from django.utils.encoding import force_str


from .emails import (
    oublier_le_lien_envoye,
    send_password_reset_link,
    send_registration_attempt_notice,
)
from .models import CustomUser
from .serializers import (
    RegisterSerializer,
    PasswordResetRequestSerializer,
    PasswordResetConfirmSerializer,
    PasswordChangeSerializer,
    AccountDeleteSerializer,
    LoginSerializer,
    RefreshSerializer,
)

# Un seul libellé par vue, sinon on devine qui est inscrit ; rendus par copie, ces dicts étant partagés.
NEUTRAL_RESPONSE = {
    "detail": "Si un compte existe pour cet email, un lien de réinitialisation vient d'être envoyé."
}

INVALID_LINK_RESPONSE = {"detail": "Lien invalide ou expiré."}

REGISTER_RESPONSE = {"detail": "Inscription reçue."}


def set_password_and_revoke(user, password):
    """Change le mot de passe sous verrou ; CustomUser.save() révoque chaque refresh du compte."""
    with transaction.atomic():
        # Repris ici pour qu'un appel isolé ne s'en passe pas : les vues le tiennent déjà.
        CustomUser.objects.verrouiller(pk=user.pk)
        user.set_password(password)
        user.save(update_fields=["password"])


class LoginView(TokenObtainPairView):
    """Connexion : délivre les jetons JWT. Endpoint PUBLIC."""
    # Déjà posé par simplejwt, mais toute vue publique le déclare.
    permission_classes = [AllowAny]
    # Sous-classée pour le quota et le serializer ; le quota compte les appels, pas les échecs.
    throttle_scope = "login"
    serializer_class = LoginSerializer


class LoginRefreshView(TokenRefreshView):
    """Renouvellement des jetons JWT. Endpoint PUBLIC : le refresh envoyé tient lieu d'identité."""
    permission_classes = [AllowAny]
    serializer_class = RefreshSerializer


class RegisterView(generics.CreateAPIView):
    """Inscription d'un nouvel utilisateur. Endpoint PUBLIC."""
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]
    throttle_scope = "register"

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]

        existant = CustomUser.objects.filter(email=email).first()
        if existant is None:
            try:
                # Savepoint : l'inscription concurrente de la même adresse lève ici, pas plus haut.
                with transaction.atomic():
                    serializer.save()
            except IntegrityError:
                existant = CustomUser.objects.get(email=email)
        else:
            # Hachage jeté : sans lui, une adresse prise répondrait plus vite qu'une neuve.
            make_password(serializer.validated_data["password"])
        if existant is not None:
            send_registration_attempt_notice(existant)

        # Même réponse qu'une adresse soit prise ou non : la différence ne part que par email, à son titulaire.
        return Response(dict(REGISTER_RESPONSE), status=status.HTTP_201_CREATED)


class PasswordResetRequestView(APIView):
    """Étape 1 : envoie par email un lien de réinitialisation. Endpoint PUBLIC."""
    permission_classes = [AllowAny]
    # Quota le plus bas : chaque appel envoie un vrai email, le relais finirait sur liste noire.
    throttle_scope = "password_reset"

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = CustomUser.objects.normalize_email(serializer.validated_data["email"])

        # is_active : un compte pas encore validé choisirait un mot de passe pour buter au login.
        # Un compte sans mot de passe utilisable s'en redonne un : voulu, la suspension passe par is_active.
        try:
            user = CustomUser.objects.get(email=email, is_active=True)
        except CustomUser.DoesNotExist:
            user = None

        if user is not None:
            send_password_reset_link(user)

        return Response(dict(NEUTRAL_RESPONSE), status=status.HTTP_200_OK)


class PasswordResetConfirmView(APIView):
    """Étape 2 : vérifie le token et applique le nouveau mot de passe. Endpoint PUBLIC."""
    permission_classes = [AllowAny]
    # Le token ne se devine pas : le quota borne le coût des validateurs et de PBKDF2.
    # Scope à part : demande et confirmation ne se consomment pas leur quota.
    throttle_scope = "password_reset_confirm"

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        # Message unique : l'uid valant base64(pk), deux messages diraient quels comptes sont actifs.
        with transaction.atomic():
            try:
                user_id = force_str(urlsafe_base64_decode(data["uid"]))
                # Un compte désactivé entre-temps ne consomme pas le lien reçu.
                user = CustomUser.objects.verrouiller(pk=user_id, is_active=True)
            except (ValueError, TypeError):
                user = None
            if user is None:
                return Response(dict(INVALID_LINK_RESPONSE), status=status.HTTP_400_BAD_REQUEST)

            # Jeton vérifié sous verrou : une seconde confirmation du même lien voit le mot de passe changé.
            if not default_token_generator.check_token(user, data["token"]):
                return Response(dict(INVALID_LINK_RESPONSE), status=status.HTTP_400_BAD_REQUEST)

            # On réinitialise quand on croit sa session volée : celle de l'attaquant tombe avec.
            set_password_and_revoke(user, data["new_password"])

        # Sur une réussite seulement : une demande restée sans confirmation garde sa borne.
        oublier_le_lien_envoye(user)
        return Response({"detail": "Mot de passe réinitialisé avec succès."},
                        status=status.HTTP_200_OK)


class PasswordChangeView(APIView):
    """Change le mot de passe du membre connecté, ferme ses autres sessions et lui rend des jetons neufs."""
    # Le mot de passe actuel se teste ici : sans quota, un jeton d'accès volé suffirait à le deviner.
    throttle_scope = "password_change"

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={"request": request})
        user = request.user
        # Verrou pris à la vérification, gardé jusqu'à l'écriture : deux changements ne valident pas le même ancien.
        with transaction.atomic():
            serializer.is_valid(raise_exception=True)
            # Celui de cet appareil compris : qui change un mot de passe compromis coupe la session volée.
            set_password_and_revoke(user, serializer.validated_data["new_password"])
            # Après la révocation, sans quoi il y passerait avec les autres ; encore sous le verrou,
            # sans quoi celle d'un changement suivant par l'admin ne le verrait pas.
            refresh = RefreshToken.for_user(user)
        return Response(
            {
                "detail": "Mot de passe modifié.",
                "access": str(refresh.access_token),
                "refresh": str(refresh),
            },
            status=status.HTTP_200_OK,
        )


class AccountDeleteView(APIView):
    """Supprime le compte du membre connecté, ses articles et ses commentaires avec, sur son mot de passe redonné."""
    # Quota : même raison que PasswordChangeView.
    throttle_scope = "account_delete"

    def delete(self, request):
        serializer = AccountDeleteSerializer(data=request.data, context={"request": request})
        # Même verrou que le changement : sinon l'ancien mot de passe supprimerait le compte en plein changement.
        with transaction.atomic():
            serializer.is_valid(raise_exception=True)
            request.user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
