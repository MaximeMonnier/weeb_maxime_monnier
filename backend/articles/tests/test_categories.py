from django.db import IntegrityError, transaction
from django.test import TestCase
from django.test.client import BOUNDARY, MULTIPART_CONTENT, encode_multipart
from django.urls import reverse

from config.outils_de_test import compte, porteur, superutilisateur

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


class CategoryApiTests(TestCase):
    """L'API lit les catégories, filtre la liste des articles par catégorie et laisse l'auteur choisir."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")
        self.qualite = Category.objects.create(name="Qualité", slug="qualite")
        self.design = Category.objects.create(name="Design", slug="design")
        self.article = Article.objects.create(title="Rangé", content="Contenu d'essai.", author=self.auteur)
        self.article.categories.add(self.qualite, self.design)
        self.autre = Article.objects.create(title="Sans rang", content="Contenu d'essai.", author=self.auteur)

    def modifier_en_multipart(self, champs):
        # Le client de test n'encode en multipart que le POST.
        return self.client.patch(
            reverse("article-detail", args=[self.article.pk]),
            encode_multipart(BOUNDARY, champs),
            content_type=MULTIPART_CONTENT,
            headers=porteur(self.auteur),
        )

    def test_la_liste_des_categories_est_ordonnee_et_sans_pagination(self):
        reponse = self.client.get(reverse("category-list"))

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json(), [
            {"name": "Design", "slug": "design"},
            {"name": "Qualité", "slug": "qualite"},
        ])

    def test_la_liste_et_le_detail_d_un_article_rendent_ses_categories(self):
        attendu = [{"name": "Design", "slug": "design"}, {"name": "Qualité", "slug": "qualite"}]

        liste = self.client.get(reverse("article-list")).json()["results"]
        detail = self.client.get(reverse("article-detail", args=[self.article.pk])).json()

        self.assertEqual({a["title"]: a["categories"] for a in liste}, {"Rangé": attendu, "Sans rang": []})
        self.assertEqual(detail["categories"], attendu)

    def test_le_filtre_ne_rend_que_les_articles_de_la_categorie(self):
        reponse = self.client.get(reverse("article-list"), {"category": "design"})

        self.assertEqual([a["title"] for a in reponse.json()["results"]], ["Rangé"])

    def test_un_slug_inconnu_filtre_a_vide(self):
        reponse = self.client.get(reverse("article-list"), {"category": "inconnue"})

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json()["results"], [])

    def test_un_caractere_nul_dans_le_filtre_n_est_pas_une_erreur_serveur(self):
        reponse = self.client.get(reverse("article-list"), {"category": "design\x00"})

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual([a["title"] for a in reponse.json()["results"]], ["Rangé"])

    def test_la_creation_accepte_des_slugs_en_json(self):
        reponse = self.client.post(
            reverse("article-list"),
            {"title": "Neuf", "content": "Contenu d'essai.", "category_slugs": ["design"]},
            content_type="application/json",
            headers=porteur(self.auteur),
        )

        self.assertEqual(reponse.status_code, 201)
        self.assertEqual(reponse.json()["categories"], [{"name": "Design", "slug": "design"}])
        self.assertNotIn("category_slugs", reponse.json())

    def test_un_slug_inconnu_est_refuse_sur_son_champ(self):
        reponse = self.client.post(
            reverse("article-list"),
            {"title": "Neuf", "content": "Contenu d'essai.", "category_slugs": ["inconnue"]},
            content_type="application/json",
            headers=porteur(self.auteur),
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("category_slugs", reponse.json())
        self.assertFalse(Article.objects.filter(title="Neuf").exists())

    def test_un_caractere_nul_dans_un_slug_d_ecriture_est_refuse_sur_son_champ(self):
        reponse = self.client.post(
            reverse("article-list"),
            {"title": "Neuf", "content": "Contenu d'essai.", "category_slugs": ["design\x00"]},
            content_type="application/json",
            headers=porteur(self.auteur),
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("category_slugs", reponse.json())

    def test_une_valeur_vide_en_multipart_retire_toutes_les_categories(self):
        reponse = self.modifier_en_multipart({"category_slugs": ""})

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json()["categories"], [])
        self.assertEqual(self.article.categories.count(), 0)

    def test_des_slugs_en_multipart_remplacent_les_categories(self):
        reponse = self.modifier_en_multipart({"category_slugs": ["design"]})

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.json()["categories"], [{"name": "Design", "slug": "design"}])

    def test_un_patch_sans_category_slugs_garde_les_categories(self):
        reponse = self.client.patch(
            reverse("article-detail", args=[self.article.pk]),
            {"title": "Retitré"},
            content_type="application/json",
            headers=porteur(self.auteur),
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(self.article.categories.count(), 2)
