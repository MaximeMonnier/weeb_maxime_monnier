from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.urls import reverse

from config.outils_de_test import compte

from ..models import Article


class PlanDuSiteTests(TestCase):
    def setUp(self):
        self.auteur = compte("auteur@example.com")

    def plan(self, **en_tetes):
        response = self.client.get(reverse("sitemap-articles"), **en_tetes)
        self.assertEqual(response.status_code, 200)
        return response.content.decode()

    def test_le_plan_liste_les_articles_publies_seulement(self):
        publie = Article.objects.create(title="Publié", content="Un contenu publié.", author=self.auteur)
        brouillon = Article.objects.create(
            title="Brouillon", content="Un contenu caché.", author=self.auteur, status=Article.Statut.BROUILLON,
        )

        plan = self.plan()

        self.assertIn(f"/articles/{publie.pk}</loc>", plan)
        self.assertNotIn(f"/articles/{brouillon.pk}</loc>", plan)
        self.assertIn("<lastmod>", plan)

    @override_settings(FRONTEND_URL="https://weeb.example.org", ALLOWED_HOSTS=["*"])
    def test_les_adresses_sont_celles_du_site_public(self):
        """Ni l'hôte de l'API ni l'en-tête Host du client : seul FRONTEND_URL décide."""
        article = Article.objects.create(title="Publié", content="Un contenu publié.", author=self.auteur)

        plan = self.plan(HTTP_HOST="pirate.example.net")

        self.assertIn(f"<loc>https://weeb.example.org/articles/{article.pk}</loc>", plan)
        self.assertNotIn("pirate.example.net", plan)

    def test_le_plan_ne_lit_ni_le_contenu_ni_le_texte(self):
        """Un article par ligne du plan : lire content ou texte ferait voyager chaque texte entier."""
        Article.objects.create(title="Publié", content="Un contenu publié.", author=self.auteur)

        with CaptureQueriesContext(connection) as requetes:
            self.plan()

        sql = " ".join(requete["sql"] for requete in requetes)
        self.assertIn('"articles_article"', sql)
        for colonne in ("content", "texte"):
            self.assertNotIn(f'"{colonne}"', sql)
