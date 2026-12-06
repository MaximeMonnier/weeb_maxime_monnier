from datetime import timedelta
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.tokens import RefreshToken

from config.outils_de_test import MOT_DE_PASSE, compte, rafraichir, se_connecter


class LoginThrottleTests(TestCase):
    """Le quota de connexion, seul réarmé : la suite tourne sinon avec des taux éteints."""

    PASSWORD = MOT_DE_PASSE

    def setUp(self):
        self.url = reverse("login")
        compte()
        # Le compteur vit dans un cache de processus, que rien ne vide entre deux tests.
        cache.clear()

    def tentative(self, mot_de_passe):
        return self.client.post(
            self.url,
            {"email": "membre@example.com", "password": mot_de_passe},
            content_type="application/json",
        )

    @patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"login": "5/min"})
    def test_la_sixieme_tentative_est_refusee(self):
        for _ in range(5):
            self.assertEqual(self.tentative("MauvaisMotDePasse123").status_code, 401)

        self.assertEqual(self.tentative("MauvaisMotDePasse123").status_code, 429)

    @patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"login": "5/min"})
    def test_le_quota_compte_les_appels_et_non_les_echecs(self):
        """DRF compte avant d'entrer dans la vue : le bon mot de passe consomme aussi."""
        for _ in range(5):
            self.assertEqual(self.tentative(self.PASSWORD).status_code, 200)

        self.assertEqual(self.tentative(self.PASSWORD).status_code, 429)

    def test_les_taux_sont_eteints_dans_la_suite(self):
        """Sans quoi un test enchaînant six appels échouerait sans rapport avec son sujet."""
        for _ in range(6):
            self.assertEqual(self.tentative(self.PASSWORD).status_code, 200)


class JWTRotationTests(TestCase):
    """Ce que valent les jetons après usage : la rotation seule ne révoque rien."""

    def setUp(self):
        self.logout_url = reverse("logout")
        self.membre = compte()
        self.refresh = se_connecter(self.client, self.membre.email).json()["refresh"]

    def deconnecter(self, refresh):
        return self.client.post(
            self.logout_url, {"refresh": refresh}, content_type="application/json"
        )

    def test_le_rafraichissement_rend_un_refresh_neuf(self):
        """Sans ROTATE_REFRESH_TOKENS, la réponse ne porte que `access` et ce test échoue."""
        response = rafraichir(self.client, self.refresh)

        self.assertEqual(response.status_code, 200)
        self.assertNotEqual(response.json()["refresh"], self.refresh)

    def test_le_refresh_d_un_compte_desactive_rend_401(self):
        self.membre.is_active = False
        self.membre.save()

        self.assertEqual(rafraichir(self.client, self.refresh).status_code, 401)

    def test_le_refresh_consomme_ne_ressert_pas(self):
        """La moitié qui manquerait sans BLACKLIST_AFTER_ROTATION : les deux resteraient bons."""
        rafraichir(self.client, self.refresh)

        self.assertEqual(rafraichir(self.client, self.refresh).status_code, 401)

    def test_la_deconnexion_revoque_le_refresh(self):
        # Sans en-tête : le refresh est la seule preuve, un IsAuthenticated hérité fermerait la vue.
        self.assertEqual(self.deconnecter(self.refresh).status_code, 200)

        self.assertEqual(rafraichir(self.client, self.refresh).status_code, 401)

    def test_la_deconnexion_refuse_un_refresh_deja_revoque(self):
        """Sans l'app token_blacklist, simplejwt avalerait l'erreur et rendrait 200 à vide."""
        self.deconnecter(self.refresh)

        self.assertEqual(self.deconnecter(self.refresh).status_code, 401)


class JWTMessagesTests(TestCase):
    """Les refus de simplejwt sortent en français : son app installée, et backend/locale/."""

    def setUp(self):
        self.user = compte()

    def test_la_connexion_refusee(self):
        """Traduit par le catalogue de simplejwt : tombe si l'app sort d'INSTALLED_APPS."""
        response = self.client.post(
            reverse("login"),
            {"email": "membre@example.com", "password": "MauvaisMotDePasse123"},
            content_type="application/json",
        )

        self.assertEqual(
            response.json()["detail"],
            "Aucun compte actif n'a été trouvé avec les identifiants fournis",
        )

    def test_le_refresh_expire(self):
        """Entrée fuzzy chez simplejwt : seul backend/locale/ la traduit."""
        refresh = RefreshToken.for_user(self.user)
        refresh.set_exp(lifetime=-timedelta(seconds=1))

        self.assertEqual(rafraichir(self.client, refresh).json()["detail"], "Le jeton a expiré")

    def test_le_compte_supprime(self):
        refresh = RefreshToken.for_user(self.user)
        self.user.delete()

        self.assertEqual(
            rafraichir(self.client, refresh).json()["detail"],
            "Aucun compte actif ne correspond à ce jeton.",
        )

    def test_un_jeton_illisible_sur_une_route_protegee(self):
        """Le refus mêle les deux catalogues : le motif de simplejwt, le détail du nôtre."""
        response = self.client.post(
            reverse("article-list"), {}, HTTP_AUTHORIZATION="Bearer illisible"
        )

        self.assertEqual(response.json()["detail"], "Le type de jeton fourni n'est pas valide")
        self.assertEqual(response.json()["messages"][0]["message"], "Le jeton est invalide")


class LoginTests(TestCase):
    """La porte d'entrée ne s'ouvre qu'aux comptes validés."""

    PASSWORD = MOT_DE_PASSE

    def setUp(self):
        self.url = reverse("login")
        self.membre = compte()

    def connecter(self):
        return self.client.post(
            self.url,
            {"email": self.membre.email, "password": self.PASSWORD},
            content_type="application/json",
        )

    def test_un_compte_valide_obtient_ses_deux_jetons(self):
        response = self.connecter()

        self.assertEqual(response.status_code, 200)
        self.assertIn("access", response.json())
        self.assertIn("refresh", response.json())

    def test_la_casse_de_l_email_est_ignoree(self):
        response = self.client.post(
            self.url, {"email": "Membre@Example.COM", "password": self.PASSWORD},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertIn("access", response.json())

    def test_un_compte_en_attente_n_obtient_aucun_jeton(self):
        """Le refus vient d'authenticate() : rien dans accounts ne porte ce filtre."""
        self.membre.is_active = False
        self.membre.save()

        response = self.connecter()

        # Le code autant que les clés : un 200 au corps vide passerait le seul test des clés.
        self.assertEqual(response.status_code, 401)
        self.assertNotIn("access", response.json())
        self.assertNotIn("refresh", response.json())

    def test_un_mot_de_passe_trop_long_est_refuse_sans_fermer_la_porte(self):
        """La borne tient au LoginSerializer de LoginView : la vue de simplejwt ne borne rien."""
        response = self.client.post(
            self.url, {"email": self.membre.email, "password": "A" * 129},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.json())
        self.assertEqual(self.connecter().status_code, 200)
