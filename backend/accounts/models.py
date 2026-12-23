from functools import partial

from django.db import models, transaction
from django.contrib.auth.models import (
    AbstractBaseUser,
    BaseUserManager,
    PermissionsMixin,
)

from .emails import oublier_le_lien_envoye


class UserManager(BaseUserManager):
    """Sait fabriquer un utilisateur et un superutilisateur à partir d'un email."""

    @classmethod
    def normalize_email(cls, email):
        # L'adresse entière : PostgreSQL compare l'email à la lettre près, Django ne minuscule que le domaine.
        return super().normalize_email(email).lower()

    def get_by_natural_key(self, username):
        return self.get(**{self.model.USERNAME_FIELD: self.normalize_email(username)})

    def verrouiller(self, **filtres):
        """Verrouille la ligne du compte jusqu'à la fin de la transaction et la rend, ou None."""
        # Sous lui, le hachage et la liste noire se lisent à jour. Pris avant tout autre verrou, sinon une
        # publication et la suppression du compte, qui efface ensuite ses articles, s'attendraient. L'admin
        # fait exception : il verrouille la ligne qu'il enregistre ; au pire une 500, sans rien abîmer.
        return self.select_for_update().filter(**filtres).first()

    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("L'email est obligatoire")
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        return self.create_user(email, password, **extra_fields)


def revoquer_les_refresh(user):
    """Met en liste noire chaque refresh du compte qui n'y est pas, expirés compris."""
    # Import différé : les modèles de token_blacklist pointent vers CustomUser.
    from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

    BlacklistedToken.objects.bulk_create(
        [BlacklistedToken(token=token) for token in
         OutstandingToken.objects.filter(user=user, blacklistedtoken__isnull=True)],
        # Une déconnexion, qui ne prend pas le verrou, peut inscrire l'un d'eux entre-temps.
        ignore_conflicts=True,
    )


class CustomUser(AbstractBaseUser, PermissionsMixin):
    """Utilisateur identifié par son EMAIL (pas de username)."""

    email = models.EmailField(unique=True)
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)

    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(auto_now_add=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["first_name", "last_name"]

    def __str__(self):
        return self.email

    def clean(self):
        super().clean()
        # Avant le contrôle d'unicité du formulaire d'admin, qui doit voir l'adresse finale.
        self.email = UserManager.normalize_email(self.email)

    def save(self, *args, **kwargs):
        self.email = UserManager.normalize_email(self.email)
        # Ici et non dans les vues : l'admin et `changepassword` changent aussi le mot de passe.
        # `_password` n'est posé que par set_password ; un compte neuf n'a encore aucun refresh.
        mot_de_passe_change = self._password is not None or getattr(self, "_mot_de_passe_retire", False)
        if not mot_de_passe_change or self._state.adding:
            return super().save(*args, **kwargs)
        with transaction.atomic():
            super().save(*args, **kwargs)
            revoquer_les_refresh(self)
            # Le changement périme le lien déjà envoyé : sans cela, en redemander un n'enverrait rien.
            # robust : un cache en panne ne fait pas échouer un changement déjà validé.
            transaction.on_commit(partial(oublier_le_lien_envoye, self), robust=True)
        self._mot_de_passe_retire = False

    def changer_le_mot_de_passe(self, password):
        """Change le mot de passe, sous le verrou que l'appelant tient ; save() révoque chaque refresh du compte."""
        self.set_password(password)
        self.save(update_fields=["password"])

    def set_unusable_password(self):
        super().set_unusable_password()
        # Ne pose pas `_password` : sans cette marque, retirer le mot de passe garderait les sessions.
        self._mot_de_passe_retire = True

    @property
    def public_name(self):
        """Le nom sous lequel un compte paraît côté visiteur, jamais son email."""
        # Exigés à l'inscription, pas en base : un compte créé au shell signerait d'une chaîne vide.
        return f"{self.first_name} {self.last_name}".strip() or "Auteur anonyme"
