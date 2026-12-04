from django.db import IntegrityError, transaction
from django.test import TestCase
from django.urls import reverse

from config.outils_de_test import compte, superutilisateur

from ..models import Article, Category


class CategoryModeleTests(TestCase):
    def test_str_rend_le_nom(self):
        self.assertEqual(str(Category(name="Design", slug="design")), "Design")

    def test_un_slug_deja_pris_est_refuse(self):
        Category.objects.create(name="Design", slug="design")

        with self.assertRaises(IntegrityError), transaction.atomic():
            Category.objects.create(name="Design graphique", slug="design")

    def test_la_liste_suit_l_ordre_des_noms(self):
        Category.objects.create(name="Qualité", slug="qualite")
        Category.objects.create(name="Design", slug="design")

        self.assertEqual(list(Category.objects.values_list("name", flat=True)), ["Design", "Qualité"])

    def test_un_article_sans_categorie_s_enregistre(self):
        article = Article.objects.create(
            title="Sans catégorie", content="Contenu d'essai.", author=compte("auteur@example.com"),
        )

        self.assertEqual(article.categories.count(), 0)


class CategoryAdminTests(TestCase):
    def setUp(self):
        self.client.force_login(superutilisateur())

    def test_le_formulaire_d_un_article_propose_les_categories(self):
        response = self.client.get(reverse("admin:articles_article_add"))

        self.assertContains(response, 'id="id_categories"')

    def test_la_liste_des_categories_repond(self):
        response = self.client.get(reverse("admin:articles_category_changelist"))

        self.assertEqual(response.status_code, 200)
