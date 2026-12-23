from io import StringIO
from unittest.mock import Mock, patch

from django.contrib.auth.hashers import PBKDF2PasswordHasher
from django.contrib.auth.management.commands import changepassword
from django.core.cache import cache
from django.core.management import CommandError, call_command
from django.db import transaction
from django.test import SimpleTestCase, TestCase
from django.urls import reverse
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

from config.outils_de_test import (
    MOT_DE_PASSE,
    changer_le_mot_de_passe_par_l_admin,
    compte,
    lien_de_reinitialisation,
    rafraichir,
    se_connecter,
    superutilisateur,
)

from ..models import CustomUser
from ..serializers import (
    AccountDeleteSerializer,
    LoginSerializer,
    MotDePasseField,
    PasswordChangeSerializer,
    PasswordResetConfirmSerializer,
    RegisterSerializer,
)
from ..validators import PasswordComplexityValidator, PasswordMaxLengthValidator


class PasswordValidationTests(TestCase):
    """L'inscription et la confirmation de réinitialisation passent par AUTH_PASSWORD_VALIDATORS."""

    WEAK_PASSWORD = "12345678"

    def setUp(self):
        self.register_url = reverse("register")
        self.confirm_url = reverse("password-reset-confirm")
        self.user = compte(
            "actif@example.com", "AncienMotDePasse123", first_name="A", last_name="Actif",
        )
        self.client.post(reverse("password-reset"), {"email": self.user.email},
                         content_type="application/json")
        self.uid, self.token = lien_de_reinitialisation()

    def register(self, password, email="nouveau@example.com"):
        return self.client.post(
            self.register_url,
            {"email": email, "first_name": "N", "last_name": "Nouveau", "password": password},
            content_type="application/json",
        )

    def confirm(self, new_password):
        return self.client.post(
            self.confirm_url,
            {"uid": self.uid, "token": self.token, "new_password": new_password},
            content_type="application/json",
        )

    def test_inscription_refuse_un_mot_de_passe_faible(self):
        response = self.register(self.WEAK_PASSWORD)

        self.assertEqual(response.status_code, 400)
        # Sous la clé du champ, et non à la racine : c'est là que le formulaire l'affiche.
        self.assertIn("password", response.json())
        # LANGUAGE_CODE tient les libellés de Django, validateurs de mot de passe compris.
        self.assertIn("Ce mot de passe est trop courant.", response.json()["password"])
        self.assertEqual(CustomUser.objects.filter(email="nouveau@example.com").count(), 0)

    def test_confirmation_refuse_un_mot_de_passe_faible(self):
        response = self.confirm(self.WEAK_PASSWORD)

        self.assertEqual(response.status_code, 400)
        self.assertIn("new_password", response.json())
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("AncienMotDePasse123"))

    def test_inscription_refuse_un_mot_de_passe_tire_de_l_email(self):
        """Testé à l'inscription : la confirmation ne connaît pas encore le compte, la similarité y serait muette."""
        response = self.register("Chatonbleu42", email="Chatonbleu42@example.com")

        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.json())

    def test_les_quatre_validateurs_de_django_ne_suffisent_pas(self):
        """Assez longs, ni courants ni numériques : seul le cinquième validateur les rejette."""
        # Message vérifié : sinon une règle réduite au seul chiffre refuserait encore le premier cas.
        for password in ("motdepassesansrien", "motdepasse123", "MOTDEPASSE123"):
            with self.subTest(password=password):
                response = self.register(password)

                self.assertEqual(response.status_code, 400)
                self.assertEqual(
                    response.json()["password"], [PasswordComplexityValidator.MESSAGE]
                )


class PasswordWhitespaceTests(SimpleTestCase):
    """Un champ qui retire les espaces des bords enregistrerait un autre mot de passe que celui tapé."""

    def test_les_six_champs_emploient_le_champ_commun(self):
        champs = (
            (RegisterSerializer, "password"),
            (PasswordResetConfirmSerializer, "new_password"),
            (PasswordChangeSerializer, "current_password"),
            (PasswordChangeSerializer, "new_password"),
            (AccountDeleteSerializer, "password"),
            (LoginSerializer, "password"),
        )
        for serializer, champ in champs:
            with self.subTest(serializer=serializer.__name__, champ=champ):
                field = serializer().fields[champ]
                self.assertIsInstance(field, MotDePasseField)
                self.assertEqual(field.max_length, 128)
                self.assertFalse(field.trim_whitespace)


class PasswordLengthTests(TestCase):
    """128 caractères passent, 129 non : la borne vit aux serializers."""

    # Une majuscule, une minuscule, un chiffre : seule la longueur peut faire tomber le cas.
    LIMITE = "Aa1" + "x" * 125
    AUTRE_LIMITE = "Bb2" + "y" * 125
    TROP_LONG = LIMITE + "x"

    def setUp(self):
        self.user = compte("actif@example.com", self.LIMITE, first_name="A", last_name="Actif")

    def post(self, nom_de_route, corps, **en_tetes):
        return self.client.post(
            reverse(nom_de_route), corps, content_type="application/json", **en_tetes
        )

    def assertRefuseSous(self, response, champ):
        """Un seul message, une chaîne et non un dict : l'erreur n'est pas imbriquée deux fois."""
        self.assertEqual(response.status_code, 400)
        self.assertEqual(len(response.json()[champ]), 1)
        self.assertIn("128", response.json()[champ][0])

    def changer(self, corps):
        jetons = se_connecter(self.client, self.user.email, self.LIMITE).json()
        return self.post(
            "password-change", corps, HTTP_AUTHORIZATION=f"Bearer {jetons['access']}"
        )

    def test_inscription(self):
        corps = {"email": "nouveau@example.com", "first_name": "N", "last_name": "Nouveau"}

        self.assertRefuseSous(
            self.post("register", {**corps, "password": self.TROP_LONG}), "password"
        )
        self.assertEqual(
            self.post("register", {**corps, "password": self.LIMITE}).status_code, 201
        )

    def test_confirmation_de_reinitialisation(self):
        self.post("password-reset", {"email": self.user.email})
        uid, token = lien_de_reinitialisation()
        corps = {"uid": uid, "token": token}

        self.assertRefuseSous(
            self.post("password-reset-confirm", {**corps, "new_password": self.TROP_LONG}),
            "new_password",
        )
        self.assertEqual(
            self.post(
                "password-reset-confirm", {**corps, "new_password": self.AUTRE_LIMITE}
            ).status_code,
            200,
        )

    def test_nouveau_mot_de_passe_au_changement(self):
        corps = {"current_password": self.LIMITE}

        self.assertRefuseSous(
            self.changer({**corps, "new_password": self.TROP_LONG}), "new_password"
        )
        self.assertEqual(
            self.changer({**corps, "new_password": self.AUTRE_LIMITE}).status_code, 200
        )

    def test_mot_de_passe_actuel_au_changement(self):
        """Refusé pour sa longueur avant d'être comparé : le message dit la borne, pas l'erreur."""
        corps = {"new_password": "NouveauSecret456"}

        self.assertRefuseSous(self.changer({**corps, "current_password": self.TROP_LONG}),
                              "current_password")
        self.assertEqual(self.changer({**corps, "current_password": self.LIMITE}).status_code, 200)


class PasswordChangeTests(TestCase):
    """Le changement exige le mot de passe actuel et ferme les sessions ouvertes avec l'ancien."""

    PASSWORD = MOT_DE_PASSE
    NOUVEAU = "NouveauSecret456"

    def setUp(self):
        self.url = reverse("password-change")
        self.membre = compte(first_name="Martin")
        self.session = self.connecter(self.PASSWORD).json()
        cache.clear()

    def connecter(self, mot_de_passe):
        return se_connecter(self.client, self.membre.email, mot_de_passe)

    def changer(self, corps, access=None):
        en_tetes = {"HTTP_AUTHORIZATION": f"Bearer {access}"} if access else {}
        return self.client.post(self.url, corps, content_type="application/json", **en_tetes)

    def test_le_membre_change_son_mot_de_passe_et_garde_sa_session(self):
        response = self.changer(
            {"current_password": self.PASSWORD, "new_password": self.NOUVEAU},
            self.session["access"],
        )

        self.assertEqual(response.status_code, 200)
        # Les jetons neufs sont ce qui évite de se reconnecter : le refresh d'avant est mort.
        self.assertEqual(rafraichir(self.client, response.json()["refresh"]).status_code, 200)
        self.assertEqual(self.connecter(self.NOUVEAU).status_code, 200)
        self.assertEqual(self.connecter(self.PASSWORD).status_code, 401)

    def test_les_autres_sessions_ne_se_renouvellent_plus(self):
        autre_appareil = self.connecter(self.PASSWORD).json()

        self.changer(
            {"current_password": self.PASSWORD, "new_password": self.NOUVEAU},
            self.session["access"],
        )

        self.assertEqual(rafraichir(self.client, autre_appareil["refresh"]).status_code, 401)
        self.assertEqual(rafraichir(self.client, self.session["refresh"]).status_code, 401)

    def test_une_deconnexion_concurrente_n_annule_pas_le_changement(self):
        inscrire = BlacklistedToken.objects.bulk_create

        def deconnexion_entre_lecture_et_ecriture(jetons, **options):
            BlacklistedToken.objects.create(token=jetons[0].token)
            return inscrire(jetons, **options)

        with patch.object(
            BlacklistedToken.objects, "bulk_create", side_effect=deconnexion_entre_lecture_et_ecriture
        ) as enveloppe:
            response = self.changer(
                {"current_password": self.PASSWORD, "new_password": self.NOUVEAU},
                self.session["access"],
            )

        enveloppe.assert_called_once()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.connecter(self.NOUVEAU).status_code, 200)

    def test_un_compte_desactive_pendant_le_changement_le_reste(self):
        lu_avant_le_verrou = CustomUser.objects.get(pk=self.membre.pk)
        CustomUser.objects.filter(pk=self.membre.pk).update(is_active=False)

        lu_avant_le_verrou.changer_le_mot_de_passe(self.NOUVEAU)

        relu = CustomUser.objects.get(pk=self.membre.pk)
        self.assertFalse(relu.is_active)
        self.assertTrue(relu.check_password(self.NOUVEAU))

    def test_un_compte_desactive_avant_le_verrou_est_refuse_en_401(self):
        """L'authentification a lu le compte actif ; la relecture sous verrou le trouve désactivé."""
        requete = Mock(user=CustomUser.objects.get(pk=self.membre.pk))
        CustomUser.objects.filter(pk=self.membre.pk).update(is_active=False)
        serializer = PasswordChangeSerializer(
            data={"current_password": self.PASSWORD, "new_password": self.NOUVEAU},
            context={"request": requete},
        )

        with transaction.atomic(), self.assertRaises(AuthenticationFailed):
            serializer.is_valid()

    def test_le_jeton_seul_ne_suffit_pas(self):
        for corps in (
            {"new_password": self.NOUVEAU},
            {"current_password": "MauvaisSecret789", "new_password": self.NOUVEAU},
        ):
            with self.subTest(corps=corps):
                response = self.changer(corps, self.session["access"])

                # 400 et jamais 401 : le front renouvellerait un jeton qui n'y est pour rien.
                self.assertEqual(response.status_code, 400)
                self.assertIn("current_password", response.json())
        self.assertEqual(self.connecter(self.PASSWORD).status_code, 200)

    def test_un_mot_de_passe_faible_est_refuse_comme_a_l_inscription(self):
        # Le dernier ne tombe que par la similarité, muette à la réinitialisation faute de titulaire.
        for faible in ("12345678", "motdepasse1", "Membre@example.com1"):
            with self.subTest(mot_de_passe=faible):
                response = self.changer(
                    {"current_password": self.PASSWORD, "new_password": faible},
                    self.session["access"],
                )

                self.assertEqual(response.status_code, 400)
                self.assertIn("new_password", response.json())
        self.assertEqual(self.connecter(self.PASSWORD).status_code, 200)

    @patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"password_change": "5/hour"})
    def test_la_sixieme_tentative_est_refusee(self):
        corps = {"current_password": "MauvaisSecret789", "new_password": self.NOUVEAU}
        for _ in range(5):
            self.assertEqual(self.changer(corps, self.session["access"]).status_code, 400)

        self.assertEqual(self.changer(corps, self.session["access"]).status_code, 429)


class MotDePasseHorsDuSiteTests(TestCase):
    """L'admin et `changepassword` coupent les sessions du compte, comme la page du site."""

    NOUVEAU = "NouveauSecret456"

    def setUp(self):
        self.membre = compte()
        self.refresh = RefreshToken.for_user(self.membre)

    def test_l_admin_coupe_les_sessions(self):
        self.client.force_login(superutilisateur())

        response = changer_le_mot_de_passe_par_l_admin(self.client, self.membre.pk, self.NOUVEAU)

        self.assertEqual(response.status_code, 302)
        self.assertEqual(rafraichir(self.client, self.refresh).status_code, 401)

    def test_l_admin_garde_les_espaces_des_bords(self):
        self.client.force_login(superutilisateur())
        avec_espace = self.NOUVEAU + " "

        changer_le_mot_de_passe_par_l_admin(self.client, self.membre.pk, avec_espace)

        self.assertEqual(se_connecter(self.client, self.membre.email, avec_espace).status_code, 200)

    def test_l_admin_borne_la_longueur(self):
        self.client.force_login(superutilisateur())
        trop_long = "Aa1" + "x" * 126

        response = changer_le_mot_de_passe_par_l_admin(self.client, self.membre.pk, trop_long)

        self.assertEqual(response.status_code, 200)
        # L'aide du formulaire répète le message : seule l'erreur du champ prouve le refus.
        self.assertEqual(
            response.context["form"].errors["password2"], [PasswordMaxLengthValidator.MESSAGE]
        )
        self.membre.refresh_from_db()
        self.assertTrue(self.membre.check_password(MOT_DE_PASSE))

    def test_retirer_le_mot_de_passe_depuis_l_admin_coupe_les_sessions(self):
        self.client.force_login(superutilisateur())

        response = self.client.post(
            reverse("admin:auth_user_password_change", args=[self.membre.pk]),
            {"usable_password": "false", "unset-password": ""},
        )

        self.assertEqual(response.status_code, 302)
        self.membre.refresh_from_db()
        self.assertFalse(self.membre.has_usable_password())
        self.assertEqual(rafraichir(self.client, self.refresh).status_code, 401)

    def test_changepassword_coupe_les_sessions(self):
        with patch.object(changepassword.Command, "_get_pass", return_value=self.NOUVEAU):
            call_command("changepassword", self.membre.email, stdout=StringIO())

        self.assertEqual(rafraichir(self.client, self.refresh).status_code, 401)

    def test_changepassword_redemande_un_mot_de_passe_refuse(self):
        saisies = ["court", "court", self.NOUVEAU, "Different789", self.NOUVEAU, self.NOUVEAU]
        with patch.object(changepassword.Command, "_get_pass", side_effect=saisies):
            # L'adresse se lit sans tenir compte des majuscules, comme à la connexion.
            call_command(
                "changepassword", self.membre.email.upper(), stdout=StringIO(), stderr=StringIO(),
            )

        self.membre.refresh_from_db()
        self.assertTrue(self.membre.check_password(self.NOUVEAU))

    def test_changepassword_s_arrete_sans_rien_changer(self):
        cas = {"trois refus": self.membre.email, "compte inconnu": "inconnu@example.com", "sans adresse": None}
        for nom, email in cas.items():
            with self.subTest(cas=nom), self.assertRaises(CommandError), \
                    patch.object(changepassword.Command, "_get_pass", return_value="court"):
                call_command(
                    "changepassword", *filter(None, [email]), stdout=StringIO(), stderr=StringIO(),
                )

        self.membre.refresh_from_db()
        self.assertTrue(self.membre.check_password(MOT_DE_PASSE))

    def test_une_mise_a_niveau_du_hachage_garde_les_sessions(self):
        with patch.object(PBKDF2PasswordHasher, "must_update", return_value=True):
            self.assertTrue(self.membre.check_password(MOT_DE_PASSE))

        self.assertEqual(rafraichir(self.client, self.refresh).status_code, 200)
