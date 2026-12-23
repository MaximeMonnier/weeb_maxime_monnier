from io import StringIO
from unittest.mock import patch

from django.contrib.auth.management.commands import changepassword
from django.contrib.auth.tokens import default_token_generator
from django.core.management import call_command
from django.test import Client
from django.urls import reverse
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.admin import ChangementDeSonMotDePasse
from accounts.models import CustomUser
from config.outils_de_test import (
    MOT_DE_PASSE, CourseTestCase, compte, rafraichir, superutilisateur, supprimer_le_compte,
)


class DesactivationConcurrenteTests(CourseTestCase):
    """Un compte désactivé pendant que son mot de passe change hors du site le reste."""

    NOUVEAU = "NouveauSecret456"

    def desactiver_pendant(self, changer, user):
        reponse, _ = self.course(
            changer, lambda: CustomUser.objects.filter(pk=user.pk).update(is_active=False),
            CustomUser, "set_password",
        )
        user.refresh_from_db()
        self.assertFalse(user.is_active)
        self.assertTrue(user.check_password(self.NOUVEAU))
        return reponse

    def test_changepassword_garde_la_desactivation(self):
        membre = compte()

        with patch.object(changepassword.Command, "_get_pass", return_value=self.NOUVEAU):
            self.desactiver_pendant(
                lambda: call_command("changepassword", membre.email, stdout=StringIO()), membre,
            )

    def test_changer_le_sien_dans_l_admin_garde_la_desactivation(self):
        administrateur = superutilisateur()
        client = Client()
        client.force_login(administrateur)

        reponse = self.desactiver_pendant(
            lambda: client.post(reverse("admin:password_change"), {
                "old_password": MOT_DE_PASSE,
                "new_password1": self.NOUVEAU, "new_password2": self.NOUVEAU,
            }),
            administrateur,
        )

        self.assertRedirects(
            reponse, reverse("admin:password_change_done"), fetch_redirect_response=False,
        )

    def test_un_ancien_mot_de_passe_perime_a_l_instant_est_refuse_dans_l_admin(self):
        # Tombe si l'ancien mot de passe n'est jugé qu'avant le verrou : il écraserait le nouveau.
        administrateur = superutilisateur()
        client = Client()
        client.force_login(administrateur)

        def reinitialiser():
            CustomUser.objects.get(pk=administrateur.pk).changer_le_mot_de_passe("PoseEntreTemps789")

        reponse, _ = self.course(
            lambda: client.post(reverse("admin:password_change"), {
                "old_password": MOT_DE_PASSE,
                "new_password1": self.NOUVEAU, "new_password2": self.NOUVEAU,
            }),
            reinitialiser, ChangementDeSonMotDePasse, "save",
        )

        self.assertEqual(reponse.status_code, 403)
        administrateur.refresh_from_db()
        self.assertTrue(administrateur.check_password("PoseEntreTemps789"))


class RotationConcurrenteTests(CourseTestCase):
    """Une rotation concurrente d'une révocation n'émet pas de refresh qui lui survive."""

    NOUVEAU = "NouveauSecret456"

    def setUp(self):
        self.membre = compte(first_name="Martin")
        jetons = RefreshToken.for_user(self.membre)
        self.refresh, self.access = str(jetons), str(jetons.access_token)

    def changer(self):
        return Client().post(
            reverse("password-change"),
            {"current_password": MOT_DE_PASSE, "new_password": self.NOUVEAU},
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

    def test_le_refresh_rendu_par_un_changement_tombe_avec_le_changement_suivant(self):
        # Tombe si le refresh s'émet après le verrou : la révocation de l'admin passerait avant lui.
        def changer_par_l_admin():
            membre = CustomUser.objects.get(pk=self.membre.pk)
            membre.set_password("PoseParLAdmin789")
            membre.save()

        changement, _ = self.course(self.changer, changer_par_l_admin, RefreshToken, "for_user")

        self.assertEqual(changement.status_code, 200)
        self.assertEqual(rafraichir(Client(), changement.json()["refresh"]).status_code, 401)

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
            self.reinitialiser, self.reinitialiser, CustomUser, "changer_le_mot_de_passe",
        )

        self.assertEqual(sorted([premiere.status_code, seconde.status_code]), [200, 400])

    def test_deux_changements_concurrents_n_en_valident_qu_un(self):
        # Tombe si l'ancien mot de passe est vérifié hors du verrou : les deux le trouveraient bon.
        premier, second = self.course(
            self.changer, self.changer, CustomUser, "changer_le_mot_de_passe",
        )

        self.assertEqual(premier.status_code, 200)
        self.assertEqual(second.status_code, 400)

    def supprimer(self):
        return supprimer_le_compte(self.membre)

    def test_une_suppression_pendant_le_changement_est_refusee(self):
        # Tombe sans le verrou : l'ancien mot de passe supprimerait le compte en plein changement.
        changement, suppression = self.course(
            self.changer, self.supprimer, CustomUser, "changer_le_mot_de_passe",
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
                {"email": self.membre.email.upper(), "password": MOT_DE_PASSE},
                content_type="application/json",
            )

        changement, connexion = self.course(
            self.changer, se_connecter, BlacklistedToken.objects, "bulk_create",
        )

        self.assertEqual(changement.status_code, 200)
        self.assertEqual(connexion.status_code, 401)
