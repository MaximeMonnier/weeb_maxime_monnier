from datetime import UTC, datetime, timedelta
from io import StringIO
from unittest.mock import patch

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.throttling import ScopedRateThrottle

from config.outils_de_test import (
    compte,
    jouer_la_migration,
    noter,
    porteur,
    superutilisateur,
    textes_de_l_historique,
)

from .models import LONGUEUR_MESSAGE_MAX, LONGUEUR_MESSAGE_MIN, Contact

MESSAGE = {
    "first_name": "Jean",
    "last_name": "Dupont",
    "email": "jean.dupont@example.com",
    "subject": "Une question sur vos services",
    "message": "Bonjour, j'aimerais des précisions.",
}


def envoyer(client, corps):
    return client.post(reverse("contact"), corps, content_type="application/json")


class ContactEnvoiPublicTests(TestCase):
    """Envoyer n'exige aucun compte : tout tient à l'AllowAny de la vue."""

    def test_un_visiteur_sans_compte_est_accepte(self):
        response = envoyer(self.client, MESSAGE)

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Contact.objects.count(), 1)

    def test_le_message_est_enregistre_tel_quel(self):
        envoyer(self.client, MESSAGE)
        contact = Contact.objects.get()

        for champ, valeur in MESSAGE.items():
            with self.subTest(champ=champ):
                self.assertEqual(getattr(contact, champ), valeur)


class ContactValidationTests(TestCase):
    """Sans blank ni null au modèle, les cinq champs sont requis sans que le serializer le dise."""

    def test_chaque_champ_est_obligatoire(self):
        for champ in MESSAGE:
            with self.subTest(champ=champ):
                corps = {cle: valeur for cle, valeur in MESSAGE.items() if cle != champ}
                response = envoyer(self.client, corps)

                self.assertEqual(response.status_code, 400)
                self.assertIn(champ, response.json())

        self.assertEqual(Contact.objects.count(), 0)

    def test_un_champ_vide_ne_vaut_pas_un_champ_absent(self):
        for champ in MESSAGE:
            with self.subTest(champ=champ):
                response = envoyer(self.client, {**MESSAGE, champ: ""})

                self.assertEqual(response.status_code, 400)
                self.assertIn(champ, response.json())

        self.assertEqual(Contact.objects.count(), 0)

    def test_un_email_malforme_est_refuse(self):
        response = envoyer(self.client, {**MESSAGE, "email": "jean.dupont"})

        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.json())
        self.assertEqual(Contact.objects.count(), 0)

    def test_un_sujet_plus_long_que_le_champ_est_refuse(self):
        """max_length vit au modèle : le ModelSerializer en fait un 400 avant PostgreSQL."""
        response = envoyer(self.client, {**MESSAGE, "subject": "S" * 151})

        self.assertEqual(response.status_code, 400)
        self.assertIn("subject", response.json())
        self.assertEqual(Contact.objects.count(), 0)
        self.assertEqual(envoyer(self.client, {**MESSAGE, "subject": "S" * 150}).status_code, 201)

    def test_un_message_plus_long_que_la_borne_est_refuse(self):
        response = envoyer(self.client, {**MESSAGE, "message": "M" * (LONGUEUR_MESSAGE_MAX + 1)})

        self.assertEqual(response.status_code, 400)
        self.assertIn("message", response.json())
        self.assertEqual(Contact.objects.count(), 0)
        court_assez = {**MESSAGE, "message": "M" * LONGUEUR_MESSAGE_MAX}
        self.assertEqual(envoyer(self.client, court_assez).status_code, 201)

    def test_un_message_de_moins_de_10_caracteres_est_refuse(self):
        response = envoyer(self.client, {**MESSAGE, "message": "M" * (LONGUEUR_MESSAGE_MIN - 1)})

        self.assertEqual(response.status_code, 400)
        self.assertIn("message", response.json())
        self.assertEqual(Contact.objects.count(), 0)
        assez_long = {**MESSAGE, "message": "M" * LONGUEUR_MESSAGE_MIN}
        self.assertEqual(envoyer(self.client, assez_long).status_code, 201)


class ContactDateImposeeTests(TestCase):
    """La date d'arrivée vient du serveur, quoi qu'en dise le corps envoyé."""

    def test_la_date_envoyee_par_le_client_est_ignoree(self):
        response = envoyer(self.client, {**MESSAGE, "created_at": "2000-01-01T00:00:00Z"})

        self.assertEqual(response.status_code, 201)
        # À une minute près : la suite ne date rien de 2000.
        self.assertGreater(Contact.objects.get().created_at, timezone.now() - timedelta(minutes=1))

    def test_la_reponse_de_creation_porte_la_date_sans_id(self):
        """La date n'a que cette sortie (aucune route de lecture) ; l'id séquentiel resterait lisible."""
        response = envoyer(self.client, MESSAGE)

        self.assertEqual(
            parse_datetime(response.json()["created_at"]), Contact.objects.get().created_at,
        )
        self.assertNotIn("id", response.json())


class ContactLectureTests(TestCase):
    """Les messages reçus ne ressortent jamais par l'API : ils ne se lisent que dans l'admin."""

    def setUp(self):
        Contact.objects.create(**MESSAGE)

    def test_la_liste_n_existe_pas_pour_un_visiteur(self):
        """405 et non 403 : CreateAPIView ne monte que POST, il n'y a pas de lecture à protéger."""
        response = self.client.get(reverse("contact"))

        self.assertEqual(response.status_code, 405)
        self.assertNotIn(MESSAGE["email"], response.content.decode())

    def test_la_liste_n_existe_pas_davantage_pour_un_membre(self):
        response = self.client.get(reverse("contact"), headers=porteur(compte()))

        self.assertEqual(response.status_code, 405)
        self.assertNotIn(MESSAGE["email"], response.content.decode())


class ContactAdminTests(TestCase):
    """L'équipe lit et supprime un message, sans le réécrire ni en créer."""

    def setUp(self):
        self.contact = Contact.objects.create(**MESSAGE)
        # force_login : l'admin n'ouvre ses pages qu'à une session, l'API qu'au JWT.
        self.admin = superutilisateur()
        self.client.force_login(self.admin)
        self.fiche = reverse("admin:contact_contact_change", args=[self.contact.pk])

    def test_la_fiche_se_lit_sans_se_modifier(self):
        self.assertContains(self.client.get(self.fiche), MESSAGE["email"])

        response = self.client.post(self.fiche, {**MESSAGE, "message": "Un message réécrit."})

        self.assertEqual(response.status_code, 403)
        self.contact.refresh_from_db()
        self.assertEqual(self.contact.message, MESSAGE["message"])

    def test_l_admin_ne_cree_pas_de_message(self):
        self.assertEqual(self.client.get(reverse("admin:contact_contact_add")).status_code, 403)

    def test_un_message_se_supprime_et_son_sujet_avec_lui(self):
        noter(self.admin, Contact, self.contact.pk, MESSAGE["subject"])
        self.assertIn(MESSAGE["subject"], textes_de_l_historique())

        self.client.post(reverse("admin:contact_contact_delete", args=[self.contact.pk]), {"post": "yes"})

        self.assertFalse(Contact.objects.exists())
        # L'admin note aussi sa propre suppression : le signal l'efface avec les autres lignes.
        self.assertEqual(textes_de_l_historique(), set())


class ContactHistoriqueTests(TestCase):
    """Le sujet d'un message supprimé avant le signal ne reste pas dans l'historique de l'administration."""

    def test_historique_des_messages_deja_supprimes_efface_par_la_migration(self):
        admin = superutilisateur()
        contact = Contact.objects.create(**MESSAGE)
        noter(admin, Contact, contact.pk, MESSAGE["subject"])
        # Une ligne d'avant le signal : son message n'existe plus.
        noter(admin, Contact, 987654, "Un ancien sujet")
        self.assertEqual(textes_de_l_historique(), {MESSAGE["subject"], "Un ancien sujet"})

        jouer_la_migration(
            "contact.migrations.0005_historique_des_messages_supprimes",
            "effacer_l_historique_des_messages_supprimes",
        )

        self.assertEqual(textes_de_l_historique(), {MESSAGE["subject"]})


class ContactThrottleTests(TestCase):
    """Le quota est le seul frein au remplissage de la table d'un endpoint public."""

    def setUp(self):
        # Le compteur vit dans un cache de processus, que rien ne vide entre deux tests.
        cache.clear()

    # Taux éteint pour la suite par settings/test.py : réarmé ici, sinon aucun refus.
    @patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"contact": "5/hour"})
    def test_le_sixieme_message_de_l_heure_est_refuse(self):
        for _ in range(5):
            self.assertEqual(envoyer(self.client, MESSAGE).status_code, 201)

        self.assertEqual(envoyer(self.client, MESSAGE).status_code, 429)
        self.assertEqual(Contact.objects.count(), 5)

    @patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"contact": "5/hour"})
    def test_un_envoi_refuse_consomme_le_quota(self):
        """DRF compte avant la vue : sinon le quota se contournerait par des 400."""
        for _ in range(5):
            self.assertEqual(envoyer(self.client, {}).status_code, 400)

        self.assertEqual(envoyer(self.client, MESSAGE).status_code, 429)
        self.assertEqual(Contact.objects.count(), 0)


class ContactOrdreTests(TestCase):
    """Du plus récent au plus ancien, et seul Meta.ordering le dit."""

    def setUp(self):
        # Créés dans le désordre : sinon l'ordre des id suffirait et un Meta.ordering retiré passerait.
        # auto_now_add écrase la date passée à create(), d'où l'UPDATE.
        for sujet, jours in (("Intermédiaire", 1), ("Ancien", 2), ("Récent", 0)):
            contact = Contact.objects.create(**{**MESSAGE, "subject": sujet})
            Contact.objects.filter(pk=contact.pk).update(
                created_at=timezone.now() - timedelta(days=jours),
            )

    def test_les_messages_vont_du_plus_recent_au_plus_ancien(self):
        self.assertEqual(
            [contact.subject for contact in Contact.objects.all()],
            ["Récent", "Intermédiaire", "Ancien"],
        )


class ContactModeleTests(TestCase):
    """Cinq champs saisis, une date posée par le serveur, le sujet pour étiquette."""

    def test_le_sujet_sert_d_etiquette(self):
        """Le sujet titre le formulaire de l'admin, au lieu de « Contact object (1) »."""
        self.assertEqual(str(Contact.objects.create(**MESSAGE)), MESSAGE["subject"])


class ContactPurgeTests(TestCase):
    """La commande purger_contacts tient la durée promise par la section « Combien de temps » de /privacy."""

    # Heure figée : sinon la seconde écoulée ferait supprimer le message de 90 jours pile.
    MAINTENANT = datetime(2026, 1, 1, 12, tzinfo=UTC)

    def setUp(self):
        # auto_now_add écrase toute date passée à create(), d'où l'UPDATE.
        for sujet, age in (
            ("Limite", timedelta(days=90)),
            ("Ancien", timedelta(days=90, seconds=1)),
            ("Récent", timedelta(days=1)),
        ):
            contact = Contact.objects.create(**{**MESSAGE, "subject": sujet})
            Contact.objects.filter(pk=contact.pk).update(created_at=self.MAINTENANT - age)

    def purger(self, *options):
        """Lance la commande à l'heure figée et rend ce qu'elle affiche."""
        sortie = StringIO()
        with patch("django.utils.timezone.now", return_value=self.MAINTENANT):
            call_command("purger_contacts", *options, stdout=sortie)
        return sortie.getvalue()

    def sujets_restants(self):
        return set(Contact.objects.values_list("subject", flat=True))

    def test_un_message_plus_ancien_est_supprime_et_les_autres_gardes(self):
        sortie = self.purger()

        self.assertEqual(self.sujets_restants(), {"Limite", "Récent"})
        self.assertIn("1 message(s)", sortie)

    def test_dry_run_compte_sans_rien_supprimer(self):
        sortie = self.purger("--dry-run")

        self.assertEqual(Contact.objects.count(), 3)
        self.assertIn("1 message(s)", sortie)
