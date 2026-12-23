"""Le rapport d'une 500 part aux ADMINS sans mot de passe, jeton, email du compte, IP ni Referer."""

from unittest.mock import patch
from urllib.parse import urlencode

from django.core import mail
from django.db import IntegrityError
from django.test import Client, TestCase, override_settings
from django.urls import reverse
from rest_framework_simplejwt.tokens import AccessToken

from accounts.views import PasswordChangeView
from articles.views import ArticleViewSet
from config.outils_de_test import MOT_DE_PASSE, compte


@override_settings(ADMINS=["equipe@weeb.local"])
class RapportDErreurTests(TestCase):
    """Le rapport d'une 500 part aux ADMINS sans mot de passe, jeton, email du compte, IP ni Referer."""

    def test_une_500_envoie_un_seul_rapport_sans_donnee_personnelle(self):
        membre = compte("membre@weeb.local")
        jeton = str(AccessToken.for_user(membre))
        mots_de_passe = {"current_password": MOT_DE_PASSE, "new_password": "NouveauSecret456"}
        en_tetes = {
            "REMOTE_ADDR": "198.51.100.9",
            "HTTP_X_REAL_IP": "203.0.113.8",
            "HTTP_X_FORWARDED_FOR": "203.0.113.7",
            "HTTP_FORWARDED": "for=203.0.113.6",
            "HTTP_CF_CONNECTING_IP": "203.0.113.5",
            "HTTP_REFERER": "https://weeb.example/reset-password?uid=MQ&token=jeton-encore-valable",
        }
        # Sinon le client relance l'exception au test, avant tout envoi.
        client = Client(raise_request_exception=False)

        with patch.object(PasswordChangeView, "post", side_effect=RuntimeError("panne simulée")):
            response = client.post(
                reverse("password-change"),
                urlencode(mots_de_passe),
                content_type="application/x-www-form-urlencoded",
                HTTP_AUTHORIZATION=f"Bearer {jeton}",
                **en_tetes,
            )

        self.assertEqual(response.status_code, 500)
        self.assertEqual(len(mail.outbox), 1)
        rapport = mail.outbox[0]
        self.assertEqual(rapport.to, ["equipe@weeb.local"])
        self.assertEqual(rapport.alternatives, [])
        # Les clés restent : le rapport a bien lu le corps et les en-têtes qu'il masque.
        for cle in [*mots_de_passe, *en_tetes]:
            self.assertIn(cle, rapport.body)
        for fuite in [*mots_de_passe.values(), *en_tetes.values(), jeton, membre.email]:
            self.assertNotIn(fuite, rapport.body)

    def test_les_parametres_get_et_le_message_sql_sont_masques(self):
        message = "Key (email)=(fuite@example.com) already exists."
        erreur_sql = IntegrityError(message)
        erreur_sql.__cause__ = Exception(f"DETAIL: {message}")
        # L'erreur SQL enfouie sous une autre : sa cause sort par les cadres, pas par la valeur.
        erreur_enfouie = RuntimeError("panne simulée")
        erreur_enfouie.__cause__ = erreur_sql
        # Adresse écrite en clair : un dictionnaire serait encodé en `fuite%40example.com`.
        adresse = reverse("article-list") + "?email=fuite@example.com"
        client = Client(raise_request_exception=False)

        for erreur, valeur in [(erreur_sql, "IntegrityError"), (erreur_enfouie, "panne simulée")]:
            with self.subTest(erreur=valeur):
                mail.outbox.clear()
                with patch.object(ArticleViewSet, "list", side_effect=erreur):
                    response = client.get(adresse, RAW_URI=adresse)

                self.assertEqual(response.status_code, 500)
                rapport = mail.outbox[0].body
                self.assertIn("email = '********************'", rapport)
                self.assertIn(f"Exception Value: {valeur}", rapport)
                self.assertNotIn("fuite@example.com", rapport)
