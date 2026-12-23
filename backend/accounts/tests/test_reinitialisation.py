from smtplib import SMTPException
from unittest.mock import patch

from django.core import mail
from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework.throttling import ScopedRateThrottle

from config.outils_de_test import (
    changer_le_mot_de_passe_par_l_admin,
    compte,
    lien_de_reinitialisation,
    porteur,
    rafraichir,
    se_connecter,
    superutilisateur,
)

from ..emails import MAIL_RETRY_WINDOW
from ..views import INVALID_LINK_RESPONSE, NEUTRAL_RESPONSE


class PasswordResetRequestTests(TestCase):
    """La demande répond la même chose dans tous les cas et n'écrit le lien que par email."""

    def setUp(self):
        self.url = reverse("password-reset")
        # La borne des envois vit dans le cache, que TestCase ne remet pas à zéro.
        cache.clear()
        self.active_user = compte("actif@example.com", first_name="A", last_name="Actif")
        self.inactive_user = compte(
            "inactif@example.com", first_name="I", last_name="Inactif", is_active=False,
        )

    def request_reset(self, email):
        return self.client.post(self.url, {"email": email}, content_type="application/json")

    def test_compte_actif_recoit_le_lien_sans_rien_renvoyer(self):
        response = self.request_reset("actif@example.com")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), NEUTRAL_RESPONSE)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["actif@example.com"])
        self.assertEqual(mail.outbox[0].subject, "Weeb : réinitialisation de votre mot de passe")
        self.assertIn("/reset-password?uid=", mail.outbox[0].body)

    def test_un_compte_sans_mot_de_passe_utilisable_recoit_le_lien(self):
        """Contre le défaut de Django, qui l'écarte : ici la suspension passe par is_active."""
        compte("sans@example.com", password=None)

        self.request_reset("sans@example.com")

        self.assertEqual([message.to for message in mail.outbox], [["sans@example.com"]])

    def test_le_lien_annonce_sa_duree_de_validite(self):
        self.request_reset("actif@example.com")

        self.assertIn("valable 60 minutes", mail.outbox[0].body)

    def test_la_casse_de_l_email_est_ignoree(self):
        response = self.request_reset("Actif@Example.com")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["actif@example.com"])

    def test_un_echec_d_envoi_repond_pareil(self):
        """Un 500 ne partirait que pour un compte existant : il dirait quelles adresses en ont un."""
        with patch("accounts.emails.send_mail", side_effect=SMTPException), \
                self.assertLogs("accounts.emails", "ERROR"):
            response = self.request_reset("actif@example.com")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), NEUTRAL_RESPONSE)

    def test_un_envoi_perdu_raccourcit_la_fenetre(self):
        """Sans quoi le membre qui redemande son lien n'en recevrait aucun pendant toute la fenêtre."""
        with patch("accounts.emails.send_mail", side_effect=SMTPException), \
                self.assertLogs("accounts.emails", "ERROR"), \
                patch("accounts.emails.cache.set", wraps=cache.set) as pose:
            self.request_reset("actif@example.com")

        pose.assert_called_once_with(f"lien-reinitialisation:{self.active_user.pk}", True, MAIL_RETRY_WINDOW)
        # La borne tient pendant la fenêtre courte : un relais en panne ne la lève pas.
        self.request_reset("actif@example.com")
        self.assertEqual(mail.outbox, [])

    def test_email_inconnu_repond_exactement_pareil(self):
        known = self.request_reset("actif@example.com")
        mail.outbox.clear()
        unknown = self.request_reset("jamais-inscrit@example.com")

        self.assertEqual(unknown.status_code, known.status_code)
        self.assertEqual(unknown.json(), known.json())
        self.assertEqual(mail.outbox, [])

    def test_un_seul_lien_par_compte_et_par_fenetre(self):
        """Le quota se compte par adresse IP : sans borne, une boîte recevrait un lien par IP changée."""
        reponses = [self.request_reset("actif@example.com") for _ in range(3)]

        self.assertEqual([r.json() for r in reponses], [NEUTRAL_RESPONSE] * 3)
        self.assertEqual(len(mail.outbox), 1)

        # Un autre compte garde son lien : une clé sans le compte les bornerait tous ensemble.
        compte("autre@example.com")
        self.request_reset("autre@example.com")
        self.assertEqual([m.to for m in mail.outbox], [["actif@example.com"], ["autre@example.com"]])

    def test_compte_inactif_repond_pareil_mais_ne_recoit_rien(self):
        response = self.request_reset("inactif@example.com")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), NEUTRAL_RESPONSE)
        self.assertEqual(mail.outbox, [])


class PasswordResetConfirmTests(TestCase):
    """Le lien reçu par email change bien le mot de passe, et ne sert qu'une fois."""

    def setUp(self):
        self.url = reverse("password-reset-confirm")
        self.user = compte(
            "actif@example.com", "AncienMotDePasse123", first_name="A", last_name="Actif",
        )
        self.client.post(reverse("password-reset"), {"email": self.user.email},
                         content_type="application/json")
        self.uid, self.token = lien_de_reinitialisation()

    def post(self, uid, token, new_password="NouveauMotDePasse456"):
        return self.client.post(
            self.url,
            {"uid": uid, "token": token, "new_password": new_password},
            content_type="application/json",
        )

    def confirm(self, new_password):
        return self.post(self.uid, self.token, new_password)

    def refresh_apres_connexion(self, password):
        return se_connecter(self.client, self.user.email, password).json()["refresh"]

    def test_la_session_ouverte_avant_ne_se_renouvelle_plus(self):
        refresh_avant = self.refresh_apres_connexion("AncienMotDePasse123")

        response = self.confirm("NouveauMotDePasse456")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"detail": "Mot de passe réinitialisé avec succès."})
        self.assertEqual(rafraichir(self.client, refresh_avant).status_code, 401)

    def test_la_session_ouverte_apres_se_renouvelle(self):
        self.confirm("NouveauMotDePasse456")

        refresh_apres = self.refresh_apres_connexion("NouveauMotDePasse456")

        self.assertEqual(rafraichir(self.client, refresh_apres).status_code, 200)

    def redemander(self):
        mail.outbox.clear()
        self.client.post(reverse("password-reset"), {"email": self.user.email},
                         content_type="application/json")
        return len(mail.outbox)

    def test_une_demande_apres_une_reinitialisation_reussie_envoie_un_lien(self):
        # TestCase ne valide jamais sa transaction : sans cela, la borne ne se lèverait pas.
        with self.captureOnCommitCallbacks(execute=True):
            self.confirm("NouveauMotDePasse456")

        self.assertEqual(self.redemander(), 1)

    def test_une_demande_apres_tout_autre_changement_envoie_un_lien(self):
        """Le changement périme le lien reçu : la borne tenue, le membre n'en aurait plus aucun."""
        def par_le_site():
            return self.client.post(
                reverse("password-change"),
                {"current_password": "AncienMotDePasse123", "new_password": "NouveauMotDePasse456"},
                content_type="application/json", headers=porteur(self.user),
            )

        def par_l_admin():
            self.client.force_login(superutilisateur())
            return changer_le_mot_de_passe_par_l_admin(self.client, self.user.pk, "EncoreUnAutre789")

        for changer, statut in ((par_le_site, 200), (par_l_admin, 302)):
            with self.subTest(chemin=changer.__name__):
                with self.captureOnCommitCallbacks(execute=True):
                    self.assertEqual(changer().status_code, statut)

                self.assertEqual(self.redemander(), 1)

    def test_une_confirmation_refusee_garde_la_borne_d_envoi(self):
        self.post(self.uid, "mauvais-token")

        self.assertEqual(self.redemander(), 0)

    def test_le_lien_ne_sert_quune_fois(self):
        self.assertEqual(self.confirm("NouveauMotDePasse456").status_code, 200)

        self.assertEqual(self.confirm("EncoreUnAutre789").status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("NouveauMotDePasse456"))

    def test_les_trois_echecs_sont_indistinguables(self):
        unknown_uid = self.post(
            urlsafe_base64_encode(force_bytes(self.user.pk + 10_000)), self.token
        )
        wrong_token = self.post(self.uid, "mauvais-token")
        unreadable_uid = self.post("pas-du-base64!", self.token)

        self.assertEqual(unknown_uid.status_code, 400)
        for autre in (wrong_token, unreadable_uid):
            self.assertEqual(unknown_uid.status_code, autre.status_code)
            self.assertEqual(unknown_uid.json(), autre.json())

    def test_un_compte_desactive_entre_temps_ne_peut_plus_confirmer(self):
        self.user.is_active = False
        self.user.save()

        response = self.confirm("NouveauMotDePasse456")

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), INVALID_LINK_RESPONSE)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("AncienMotDePasse123"))

    @patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"password_reset_confirm": "5/hour"})
    def test_la_sixieme_confirmation_est_refusee_meme_avec_le_bon_lien(self):
        cache.clear()
        for _ in range(5):
            self.assertEqual(self.post(self.uid, "mauvais-token").status_code, 400)

        response = self.confirm("NouveauMotDePasse456")

        self.assertEqual(response.status_code, 429)
        self.assertIn("Retry-After", response.headers)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("AncienMotDePasse123"))
