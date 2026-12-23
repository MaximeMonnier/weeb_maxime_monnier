"""Le `changepassword` de Django, qui n'écrit ici que le mot de passe."""

from django.contrib.auth.management.commands import changepassword
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import CommandError
from django.db import transaction

from accounts.models import CustomUser

ESSAIS_MAX = 3


class Command(changepassword.Command):
    help = "Change le mot de passe d'un compte, désigné par son email."

    def handle(self, *args, **options):
        # Django réécrirait tout le compte lu avant la saisie : désactivé entre-temps, il redeviendrait actif.
        if not options["username"]:
            raise CommandError("Indiquez l'email du compte.")
        try:
            compte = CustomUser.objects.get_by_natural_key(options["username"])
        except CustomUser.DoesNotExist:
            raise CommandError(f"Aucun compte à l'adresse {options['username']}.")

        password = self.demander_le_mot_de_passe(compte)
        # Verrou pris après la saisie : pendant elle, il bloquerait le compte.
        with transaction.atomic():
            compte = CustomUser.objects.verrouiller(pk=compte.pk)
            if compte is None:
                raise CommandError("Ce compte vient d'être supprimé.")
            compte.changer_le_mot_de_passe(password)
        return f"Mot de passe changé pour {compte}."

    def demander_le_mot_de_passe(self, compte):
        """Le mot de passe saisi deux fois et accepté par les validateurs, en trois essais au plus."""
        for _ in range(ESSAIS_MAX):
            password = self._get_pass("Nouveau mot de passe : ")
            if password != self._get_pass("Le même, encore une fois : "):
                self.stderr.write("Les deux saisies diffèrent.")
                continue
            try:
                validate_password(password, compte)
            except ValidationError as refus:
                self.stderr.write("\n".join(refus.messages))
            else:
                return password
        raise CommandError(f"Abandon après {ESSAIS_MAX} essais : le mot de passe n'a pas changé.")
