import importlib
import re
from smtplib import SMTPException
from unittest.mock import Mock, patch

from django.apps import apps as django_apps
from django.core import mail
from django.core.cache import cache
from django.db import connection
from django.test import Client, TestCase
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from rest_framework.throttling import ScopedRateThrottle

from articles.models import Article
from comments.models import Comment
from config.outils_de_test import MOT_DE_PASSE, compte, superutilisateur

from ..models import CustomUser
from ..views import REGISTER_RESPONSE


class RegisterTests(TestCase):
    """L'inscription crée un compte inactif dès l'écriture, répond pareil qu'une adresse soit prise ou non, et tait le mot de passe."""

    PASSWORD = "MotDePasseValide123"

    def setUp(self):
        self.url = reverse("register")
        # La borne des avis vit dans le cache, que TestCase ne remet pas à zéro.
        cache.clear()

    def inscrire(self, email="nouveau@example.com"):
        return self.client.post(
            self.url,
            {
                "email": email, "first_name": "N", "last_name": "Nouveau",
                "password": self.PASSWORD,
            },
            content_type="application/json",
        )

    def test_le_compte_cree_attend_sa_validation(self):
        """Le modèle pose is_active à True : seul l'argument donné à create_user l'en écarte."""
        response = self.inscrire()

        self.assertEqual(response.status_code, 201)
        self.assertFalse(CustomUser.objects.get(email="nouveau@example.com").is_active)

    def test_l_inscription_n_ecrit_la_ligne_qu_une_fois(self):
        """Écrit inactif d'un coup : sinon une connexion concurrente trouverait le compte actif."""
        # \b écarte les tables dérivées (accounts_customuser_groups…), que l'écriture ne touche pas.
        table = re.compile(rf"\b{CustomUser._meta.db_table}\b")

        with CaptureQueriesContext(connection) as requetes:
            response = self.inscrire()

        self.assertEqual(response.status_code, 201)
        # Seul le verbe compte : le SELECT d'unicité de l'email n'ouvre aucune fenêtre.
        verbes = [
            requete["sql"].split(maxsplit=1)[0] for requete in requetes
            if table.search(requete["sql"])
        ]
        self.assertEqual(verbes.count("INSERT"), 1, verbes)
        self.assertEqual(verbes.count("UPDATE"), 0, verbes)

    def test_la_reponse_ne_rend_ni_mot_de_passe_ni_id(self):
        """La vue rend un corps fixe, jamais serializer.data : ni hash ni `id` séquentiel."""
        response = self.inscrire()

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json(), REGISTER_RESPONSE)

    def test_un_email_deja_inscrit_repond_comme_un_nouveau(self):
        """Un 400 ou un corps différent dirait quelles adresses ont un compte."""
        neuve = self.inscrire()

        # La casse changée passe l'UniqueValidator, qui compare à la lettre près : seule l'adresse
        # à l'identique prouve qu'il a disparu.
        for email in ("nouveau@example.com", "Nouveau@Example.com"):
            with self.subTest(email=email):
                mail.outbox.clear()
                cache.clear()

                prise = self.inscrire(email)

                self.assertEqual(prise.status_code, neuve.status_code)
                self.assertEqual(prise.json(), neuve.json())
                self.assertEqual(CustomUser.objects.count(), 1)
                self.assertEqual(len(mail.outbox), 1)
                self.assertEqual(mail.outbox[0].subject, "Tentative d'inscription — Weeb")
                self.assertEqual(mail.outbox[0].to, ["nouveau@example.com"])

    def test_une_inscription_concurrente_repond_comme_une_adresse_prise(self):
        """Le compte apparu entre la lecture et l'écriture lève l'IntegrityError que la vue rattrape."""
        neuve = self.inscrire()
        mail.outbox.clear()

        # La lecture ne voit pas encore le compte : seule l'écriture le découvre.
        with patch.object(
            CustomUser.objects, "filter", return_value=Mock(spec=["first"], first=lambda: None),
        ) as lecture:
            response = self.inscrire()

        # Sans cet appel, une vue qui lirait autrement ferait passer le test sans l'IntegrityError.
        lecture.assert_called_once_with(email="nouveau@example.com")
        self.assertEqual(response.status_code, neuve.status_code)
        self.assertEqual(response.json(), neuve.json())
        self.assertEqual(CustomUser.objects.count(), 1)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].subject, "Tentative d'inscription — Weeb")
        self.assertEqual(mail.outbox[0].to, ["nouveau@example.com"])

    def test_un_echec_d_envoi_ne_change_pas_la_reponse(self):
        """Un 500 ne partirait que pour une adresse prise : il dirait quelles adresses ont un compte."""
        self.inscrire()

        with patch("accounts.views.send_mail", side_effect=SMTPException), \
                self.assertLogs("accounts.views", "ERROR"):
            response = self.inscrire()

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json(), REGISTER_RESPONSE)

    def test_un_compte_actif_recoit_le_chemin_de_la_reinitialisation(self):
        compte("nouveau@example.com")

        self.inscrire()

        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("/forgot-password", mail.outbox[0].body)
        self.assertNotIn("attend sa validation", mail.outbox[0].body)

    def test_un_compte_en_attente_recoit_le_rappel_de_validation(self):
        """La réinitialisation ignore un compte inactif : son lien ne lui enverrait rien."""
        self.inscrire()
        mail.outbox.clear()

        response = self.inscrire()

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json(), REGISTER_RESPONSE)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("attend sa validation par un administrateur", mail.outbox[0].body)
        self.assertNotIn("/forgot-password", mail.outbox[0].body)

    def test_un_seul_avis_par_adresse_et_par_fenetre(self):
        """Sans borne, chaque essai sur une adresse prise lui enverrait un avis de plus."""
        self.inscrire()
        mail.outbox.clear()

        reponses = [self.inscrire() for _ in range(3)]

        self.assertEqual([r.status_code for r in reponses], [201] * 3)
        self.assertEqual(len(mail.outbox), 1)

        # Une autre adresse garde son avis : une clé sans l'adresse les bornerait toutes ensemble.
        self.inscrire("autre@example.com")
        self.inscrire("autre@example.com")
        self.assertEqual([m.to for m in mail.outbox], [["nouveau@example.com"], ["autre@example.com"]])

    def test_une_adresse_prise_paie_le_hachage_d_une_neuve(self):
        """Sans hachage, la durée de la réponse dirait que l'adresse a déjà un compte."""
        self.inscrire()

        with patch("accounts.views.make_password") as hachage:
            self.inscrire()

        hachage.assert_called_once_with(self.PASSWORD)


class AccountDeleteTests(TestCase):
    """La suppression exige le mot de passe, emporte articles et commentaires, coupe les sessions."""

    PASSWORD = MOT_DE_PASSE

    def setUp(self):
        self.url = reverse("account-delete")
        self.membre = compte(first_name="Martin")
        Article.objects.create(title="T", content="C", author=self.membre)
        # Sous l'article d'un autre : la cascade de l'article ne l'emporterait pas.
        self.article_d_un_autre = Article.objects.create(title="A", content="C", author=compte("autre@example.com"))
        Comment.objects.create(article=self.article_d_un_autre, author=self.membre, content="Merci !")
        self.session = self.client.post(
            reverse("login"),
            {"email": self.membre.email, "password": self.PASSWORD},
            content_type="application/json",
        ).json()
        cache.clear()

    def supprimer(self, corps, access=None):
        en_tetes = {"HTTP_AUTHORIZATION": f"Bearer {access}"} if access else {}
        return self.client.delete(self.url, corps, content_type="application/json", **en_tetes)

    def test_le_membre_supprime_son_compte_ses_articles_et_ses_commentaires(self):
        response = self.supprimer({"password": self.PASSWORD}, self.session["access"])

        self.assertEqual(response.status_code, 204)
        self.assertFalse(CustomUser.objects.filter(pk=self.membre.pk).exists())
        self.assertEqual(list(Article.objects.all()), [self.article_d_un_autre])
        self.assertFalse(Comment.objects.exists())

    def test_le_refresh_emis_avant_ne_se_renouvelle_plus(self):
        self.supprimer({"password": self.PASSWORD}, self.session["access"])

        response = self.client.post(
            reverse("login-refresh"), {"refresh": self.session["refresh"]},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 401)

    def test_le_jeton_seul_ne_suffit_pas(self):
        for corps in ({}, {"password": "MauvaisSecret789"}):
            with self.subTest(corps=corps):
                response = self.supprimer(corps, self.session["access"])

                # 400 et jamais 401 : le front renouvellerait un jeton qui n'y est pour rien.
                self.assertEqual(response.status_code, 400)
                self.assertIn("password", response.json())
        self.assertTrue(CustomUser.objects.filter(pk=self.membre.pk).exists())
        self.assertTrue(Article.objects.exists())

    def test_un_visiteur_est_refuse(self):
        response = self.supprimer({"password": self.PASSWORD})

        self.assertEqual(response.status_code, 401)
        self.assertTrue(CustomUser.objects.filter(pk=self.membre.pk).exists())

    @patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"account_delete": "5/hour"})
    def test_la_sixieme_tentative_est_refusee(self):
        corps = {"password": "MauvaisSecret789"}
        for _ in range(5):
            self.assertEqual(self.supprimer(corps, self.session["access"]).status_code, 400)

        response = self.supprimer(corps, self.session["access"])

        self.assertEqual(response.status_code, 429)
        self.assertIn("Retry-After", response.headers)


class CustomUserAdminTests(TestCase):
    """L'admin des utilisateurs hashe le mot de passe saisi et ne montre jamais le hash."""

    PASSWORD = "MotDePasseValide123"

    def setUp(self):
        self.admin = superutilisateur()
        self.client.force_login(self.admin)

    def test_un_compte_cree_depuis_l_admin_peut_se_connecter(self):
        """La saisie de l'admin est hachée : un ModelAdmin nu l'enregistrerait en clair."""
        response = self.client.post(
            reverse("admin:accounts_customuser_add"),
            {
                "email": "nouveau@example.com",
                "first_name": "N",
                "last_name": "Nouveau",
                "usable_password": "true",
                "password1": self.PASSWORD,
                "password2": self.PASSWORD,
            },
        )

        self.assertEqual(response.status_code, 302)
        cree = CustomUser.objects.get(email="nouveau@example.com")
        self.assertNotEqual(cree.password, self.PASSWORD)
        login = Client().post(
            reverse("login"),
            {"email": "nouveau@example.com", "password": self.PASSWORD},
            content_type="application/json",
        )
        self.assertEqual(login.status_code, 200)

    def test_l_admin_enregistre_l_email_en_minuscules(self):
        """clean() pose l'adresse finale avant le contrôle d'unicité : sans lui, le doublon de casse passe."""
        def ajouter(email):
            return self.client.post(
                reverse("admin:accounts_customuser_add"),
                {
                    "email": email,
                    "first_name": "N",
                    "last_name": "Nouveau",
                    "usable_password": "true",
                    "password1": self.PASSWORD,
                    "password2": self.PASSWORD,
                },
            )

        self.assertEqual(ajouter("Nouveau@Example.com").status_code, 302)
        self.assertTrue(CustomUser.objects.filter(email="nouveau@example.com").exists())

        response = ajouter("NOUVEAU@example.com")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(CustomUser.objects.filter(email__iexact="nouveau@example.com").count(), 1)

    def test_le_formulaire_d_edition_masque_le_hash(self):
        response = self.client.get(
            reverse("admin:accounts_customuser_change", args=[self.admin.pk])
        )

        self.assertEqual(response.status_code, 200)
        self.assertNotContains(response, self.admin.password)
        self.assertContains(response, "../password/")

    def test_is_active_reste_modifiable_depuis_la_liste(self):
        """La seule façon d'activer un compte, l'inscription le créant inactif."""
        membre = compte(is_active=False)

        # La liste affiche les deux comptes, donc le navigateur poste les deux sous-formulaires.
        response = self.client.post(
            reverse("admin:accounts_customuser_changelist"),
            {
                "form-TOTAL_FORMS": "2",
                "form-INITIAL_FORMS": "2",
                "form-MIN_NUM_FORMS": "0",
                "form-MAX_NUM_FORMS": "1000",
                "form-0-id": str(self.admin.pk),
                "form-0-is_active": "on",
                "form-1-id": str(membre.pk),
                "form-1-is_active": "on",
                "_save": "",
            },
        )

        self.assertEqual(response.status_code, 302)
        membre.refresh_from_db()
        self.assertTrue(membre.is_active)


class EmailEnMinusculesAuModeleTests(TestCase):
    """save() minuscule l'email que create_user ne voit pas : un objects.create() ou un shell."""

    def test_un_compte_ecrit_sans_create_user_est_en_minuscules(self):
        CustomUser.objects.create(email="Code@Example.COM", first_name="C", last_name="Ode")

        self.assertTrue(CustomUser.objects.filter(email="code@example.com").exists())


class EmailEnMinusculesMigrationTests(TestCase):
    """La migration 0002 passe les emails en minuscules, ou s'arrête sur une collision de casse."""

    def setUp(self):
        migration = importlib.import_module("accounts.migrations.0002_email_en_minuscules")
        self.passer_en_minuscules = migration.passer_en_minuscules

    def forcer(self, membre, email):
        # update() contourne save() : le seul moyen de reproduire un compte d'avant la normalisation.
        CustomUser.objects.filter(pk=membre.pk).update(email=email)

    def test_les_emails_passent_en_minuscules(self):
        membre = compte("membre@example.com")
        self.forcer(membre, "Membre@Example.COM")

        self.passer_en_minuscules(django_apps, None)

        membre.refresh_from_db()
        self.assertEqual(membre.email, "membre@example.com")

    def test_une_collision_arrete_la_migration(self):
        compte("a@x.fr")
        second = compte("b@x.fr")
        autre = compte("c@x.fr")
        self.forcer(second, "A@x.fr")
        self.forcer(autre, "C@x.fr")

        with self.assertRaisesMessage(RuntimeError, "a@x.fr"):
            self.passer_en_minuscules(django_apps, None)

        # Aucune écriture avant l'arrêt : l'autre compte garde sa casse.
        self.assertEqual(
            sorted(CustomUser.objects.values_list("email", flat=True)),
            ["A@x.fr", "C@x.fr", "a@x.fr"],
        )
