from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from config.outils_de_test import compte, superutilisateur

from ..models import LONGUEUR_CONTENU_MAX, LONGUEUR_CONTENU_MIN, Article
from .outils import ajouter_par_l_admin, creer_en_json, creer_en_multipart, modifier_en_json, photo


class ArticleDatesImposeesTests(TestCase):
    """Les dates viennent du modèle : ce que le client en dit ne franchit pas l'API."""

    DATE_ANCIENNE = "2000-01-01T00:00:00Z"

    def setUp(self):
        self.auteur = compte("auteur@example.com")

    def recent(self, date):
        """Vraie date de traitement, à une minute près : la suite ne date rien de 2000."""
        return date > timezone.now() - timedelta(minutes=1)

    def test_les_dates_envoyees_a_la_creation_sont_ignorees(self):
        response = creer_en_json(
            self.client, self.auteur,
            created_at=self.DATE_ANCIENNE, updated_at=self.DATE_ANCIENNE,
        )

        self.assertEqual(response.status_code, 201)
        article = Article.objects.get(pk=response.json()["id"])
        self.assertTrue(self.recent(article.created_at))
        self.assertTrue(self.recent(article.updated_at))

    def test_les_dates_envoyees_a_la_modification_sont_ignorees(self):
        article = Article.objects.create(
            title="Article existant", content="Contenu.", author=self.auteur,
        )
        creation, modification = article.created_at, article.updated_at

        response = modifier_en_json(
            self.client, article, self.auteur,
            {"title": "Titre corrigé", "created_at": self.DATE_ANCIENNE, "updated_at": self.DATE_ANCIENNE},
        )

        self.assertEqual(response.status_code, 200)
        article.refresh_from_db()
        self.assertEqual(article.created_at, creation)
        # L'updated_at d'avant, pas created_at : les deux tombent souvent sur la même microseconde.
        self.assertGreater(article.updated_at, modification)


class ArticleLongueurTests(TestCase):
    """Les bornes du titre et du contenu, toutes au modèle : l'API et l'admin les refusent de même."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")
        self.article = Article.objects.create(
            title="Article existant", content="Contenu.", author=self.auteur,
        )

    def creer(self, content, title="Long billet"):
        return creer_en_json(self.client, self.auteur, title=title, content=content)

    def modifier(self, content):
        return modifier_en_json(self.client, self.article, self.auteur, {"content": content})

    def test_la_creation(self):
        response = self.creer("C" * (LONGUEUR_CONTENU_MAX + 1))

        self.assertEqual(response.status_code, 400)
        self.assertIn("content", response.json())
        self.assertEqual(self.creer("C" * LONGUEUR_CONTENU_MAX).status_code, 201)

    def test_la_modification(self):
        response = self.modifier("C" * (LONGUEUR_CONTENU_MAX + 1))

        self.assertEqual(response.status_code, 400)
        self.assertIn("content", response.json())
        self.article.refresh_from_db()
        self.assertEqual(self.article.content, "Contenu.")
        self.assertEqual(self.modifier("C" * LONGUEUR_CONTENU_MAX).status_code, 200)

    def test_un_contenu_de_moins_de_10_caracteres_est_refuse(self):
        response = self.creer("C" * (LONGUEUR_CONTENU_MIN - 1))

        self.assertEqual(response.status_code, 400)
        self.assertIn("content", response.json())
        self.assertEqual(self.creer("C" * LONGUEUR_CONTENU_MIN).status_code, 201)

    def test_l_admin_refuse_un_contenu_hors_des_bornes(self):
        admin = superutilisateur()
        self.client.force_login(admin)

        for cas, longueur in (("trop court", LONGUEUR_CONTENU_MIN - 1), ("trop long", LONGUEUR_CONTENU_MAX + 1)):
            with self.subTest(cas):
                response = ajouter_par_l_admin(self.client, admin, title=cas, content="C" * longueur)

                self.assertEqual(response.status_code, 200)
                # Le contenu seul : un autre champ refusé cacherait une borne disparue.
                self.assertEqual(set(response.context["adminform"].form.errors), {"content"})
                self.assertFalse(Article.objects.filter(title=cas).exists())

    def texte_au_maximum_avec_sauts_de_ligne(self):
        """Exactement au maximum, saut de ligne compté pour un caractère."""
        return "C\n" * (LONGUEUR_CONTENU_MAX // 2 - 1) + "CC"

    def test_les_sauts_de_ligne_d_un_envoi_avec_image_comptent_pour_un(self):
        """Un formulaire avec fichier envoie chaque saut de ligne en `\\r\\n`."""
        texte = self.texte_au_maximum_avec_sauts_de_ligne()

        response = creer_en_multipart(
            self.client, self.auteur,
            title="Avec image", content=texte.replace("\n", "\r\n"), cover=photo(),
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Article.objects.get(title="Avec image").content, texte)

    def test_les_sauts_de_ligne_de_l_admin_comptent_pour_un(self):
        """Le navigateur envoie aussi du `\\r\\n` depuis le champ de l'admin."""
        admin = superutilisateur()
        self.client.force_login(admin)
        texte = self.texte_au_maximum_avec_sauts_de_ligne()

        response = ajouter_par_l_admin(
            self.client, admin, title="Depuis l'admin", content=texte.replace("\n", "\r\n"),
        )

        self.assertEqual(response.status_code, 302)
        self.assertEqual(Article.objects.get(title="Depuis l'admin").content, texte)

    def test_un_titre_plus_long_que_le_champ_est_refuse(self):
        response = self.creer("Contenu d'essai.", title="T" * 201)

        self.assertEqual(response.status_code, 400)
        self.assertIn("title", response.json())
        self.assertEqual(self.creer("Contenu d'essai.", title="T" * 200).status_code, 201)
