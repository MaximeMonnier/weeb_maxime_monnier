import re
from datetime import timedelta

from django.conf import settings
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from django.utils import timezone

from config.outils_de_test import compte, porteur, superutilisateur

from ..models import LONGUEUR_CONTENU_MAX, LONGUEUR_CONTENU_MIN, Article, Category
from ..views import LONGUEUR_EXTRAIT
from .outils import article_date, photo


class ArticleSignatureTests(TestCase):
    """L'article est signé par `public_name`, jamais par l'email que rend `__str__`."""

    def setUp(self):
        self.auteur = compte("jean@example.com", first_name="Jean", last_name="Dupont")
        self.article = Article.objects.create(
            title="Article signé", content="Contenu.", author=self.auteur,
        )

    def urls(self):
        """Les deux lectures publiques, qui ne passent pas par le même serializer."""
        return {
            "liste": reverse("article-list"),
            "détail": reverse("article-detail", args=[self.article.pk]),
        }

    def signature(self, url):
        """L'auteur tel que la réponse le rend, la liste fût-elle paginée."""
        response = self.client.get(url)

        self.assertEqual(response.status_code, 200)
        corps = response.json()
        return corps["results"][0]["author"] if "results" in corps else corps["author"]

    def test_la_liste_et_le_detail_signent_du_prenom_et_du_nom(self):
        for nom, url in self.urls().items():
            with self.subTest(vue=nom):
                self.assertEqual(self.signature(url), "Jean Dupont")

    def test_aucune_adresse_electronique_ne_sort_de_la_lecture_publique(self):
        """Sur la réponse brute : un email réexposé sous une autre clé compte autant."""
        for nom, url in self.urls().items():
            with self.subTest(vue=nom):
                self.assertNotIn(self.auteur.email, self.client.get(url).content.decode())

    def test_un_compte_sans_prenom_ni_nom_est_signe_d_un_repli(self):
        """Prénom et nom ne sont exigés qu'à l'inscription : un compte créé au shell n'en a pas."""
        sans_nom = compte("sans-nom@example.com", first_name="", last_name="")
        self.article.author = sans_nom
        self.article.save()

        for nom, url in self.urls().items():
            with self.subTest(vue=nom):
                self.assertEqual(self.signature(url), "Auteur anonyme")


class ArticleOrdreTests(TestCase):
    """La liste sort du plus récent au plus ancien, et rien dans la vue ne le dit."""

    def setUp(self):
        auteur = compte("auteur@example.com")
        # Créés dans le désordre : sinon l'ordre des id suffirait et un Meta.ordering retiré passerait.
        for titre, jours in (("Intermédiaire", 1), ("Ancien", 2), ("Récent", 0)):
            article_date(
                timezone.now() - timedelta(days=jours),
                title=titre, content="Contenu.", author=auteur,
            )

    def test_la_liste_va_du_plus_recent_au_plus_ancien(self):
        # Un ?q= blanc est une liste ordinaire : le filtre de recherche ne s'arme pas.
        for parametres in ({}, {"q": " "}):
            with self.subTest(parametres=parametres):
                response = self.client.get(reverse("article-list"), parametres)

                self.assertEqual(response.status_code, 200)
                self.assertEqual(
                    [article["title"] for article in response.json()["results"]],
                    ["Récent", "Intermédiaire", "Ancien"],
                )


class ArticleExtraitDeListeTests(TestCase):
    """La liste rend l'extrait, le détail le texte : l'extrait vient de l'annotation du queryset."""

    def setUp(self):
        # Plus long que l'extrait : sinon une coupure disparue passerait inaperçue.
        self.contenu = "Phrase de démonstration. " * 20
        self.article = Article.objects.create(
            title="Article long", content=self.contenu, author=compte("auteur@example.com"),
        )

    def test_la_liste_rend_l_extrait_et_jamais_le_contenu(self):
        response = self.client.get(reverse("article-list"))

        self.assertEqual(response.status_code, 200)
        article = response.json()["results"][0]
        # Le jeu entier : ArticleCard lit aussi id, author et created_at (« Par undefined le Invalid Date »).
        self.assertEqual(
            sorted(article),
            ["author", "categories", "cover", "created_at", "excerpt", "excerpt_truncated", "id",
             "status", "title"],
        )
        self.assertEqual(article["excerpt"], self.contenu[:LONGUEUR_EXTRAIT])
        self.assertEqual(len(article["excerpt"]), LONGUEUR_EXTRAIT)

    def test_l_extrait_est_sans_marque_markdown(self):
        """Coupé dans le texte brut : un `__` ou un `_` ne reste jamais ouvert au bord de l'extrait."""
        Article.objects.create(
            title="Article en gras", content="__gras__ et _italique_ " * 20, author=self.article.author,
        )

        response = self.client.get(reverse("article-list"))

        extrait = next(a for a in response.json()["results"] if a["title"] == "Article en gras")
        self.assertTrue(extrait["excerpt_truncated"])
        self.assertEqual(len(extrait["excerpt"]), LONGUEUR_EXTRAIT)
        self.assertNotIn("_", extrait["excerpt"])

    def test_l_extrait_se_replie_sur_le_contenu_sans_texte(self):
        """Un article écrit sans passer par save() (ancienne image) n'a pas de texte : le contenu sert."""
        Article.objects.filter(pk=self.article.pk).update(texte="")

        response = self.client.get(reverse("article-list"))

        self.assertEqual(response.json()["results"][0]["excerpt"], self.contenu[:LONGUEUR_EXTRAIT])

    def test_la_liste_dit_quels_extraits_sont_coupes(self):
        """À LONGUEUR_EXTRAIT caractères pile, l'article est entier : pas de « ... »."""
        auteur = self.article.author
        Article.objects.create(
            title="Article juste", content="x" * LONGUEUR_EXTRAIT, author=auteur,
        )
        Article.objects.create(
            title="Article juste au-delà", content="x" * (LONGUEUR_EXTRAIT + 1),
            author=auteur,
        )

        response = self.client.get(reverse("article-list"))

        self.assertEqual(response.status_code, 200)
        coupes = {
            article["title"]: article["excerpt_truncated"]
            for article in response.json()["results"]
        }
        self.assertEqual(coupes, {
            "Article long": True,
            "Article juste": False,
            "Article juste au-delà": True,
        })

    def test_la_liste_ne_lit_le_contenu_qu_au_travers_de_l_extrait(self):
        """Sans le defer, content et texte voyageraient entiers de la base au serializer, qui les tairait."""
        with CaptureQueriesContext(connection) as requetes:
            response = self.client.get(reverse("article-list"))

        self.assertEqual(response.status_code, 200)
        table = connection.ops.quote_name(Article._meta.db_table)
        colonnes = [f"{table}.{connection.ops.quote_name(nom)}" for nom in ("texte", "content")]
        sql = " ".join(requete["sql"] for requete in requetes)
        # Les seules lectures permises : les fonctions de l'extrait, qui coupent en base.
        hors_extrait = re.sub(r"(?:LEFT|LENGTH)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)", "", sql)
        # Présente au moins une fois : un nom mal écrit ferait passer le refus à vide.
        self.assertTrue(any(colonne in sql for colonne in colonnes))
        for colonne in colonnes:
            self.assertNotIn(colonne, hors_extrait)

    def test_le_detail_rend_le_contenu_entier_et_pas_d_extrait(self):
        response = self.client.get(reverse("article-detail", args=[self.article.pk]))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["content"], self.contenu)
        self.assertNotIn("excerpt", response.json())
        self.assertNotIn("excerpt_truncated", response.json())


class ArticlePaginationTests(TestCase):
    """PAGE_SIZE et Meta.ordering décident seuls des pages, ni la vue ni le serializer."""

    def test_la_page_suivante_reprend_ou_la_premiere_s_arrete(self):
        auteur = compte("auteur@example.com")
        taille = settings.REST_FRAMEWORK["PAGE_SIZE"]
        total = taille + 3
        # Paires de même date, l'une à cheval sur la coupure : seul l'id les départage.
        maintenant = timezone.now()
        for rang in range(total):
            article_date(
                maintenant - timedelta(hours=(rang + 1) // 2),
                title=f"Article {rang}", content="Contenu.", author=auteur,
            )
        attendu = [
            article.pk for article in sorted(
                Article.objects.all(), key=lambda a: (a.created_at, a.pk), reverse=True,
            )
        ]

        premiere = self.client.get(reverse("article-list")).json()

        self.assertEqual(premiere["count"], total)
        self.assertIsNone(premiere["previous"])
        self.assertEqual([a["id"] for a in premiere["results"]], attendu[:taille])

        # Le lien tel que l'API le donne, et non une page recalculée par le test.
        seconde = self.client.get(premiere["next"]).json()

        self.assertIsNone(seconde["next"])
        self.assertEqual([a["id"] for a in seconde["results"]], attendu[taille:])


class ArticleDatesImposeesTests(TestCase):
    """Les dates viennent du modèle : ce que le client en dit ne franchit pas l'API."""

    DATE_ANCIENNE = "2000-01-01T00:00:00Z"

    def setUp(self):
        self.auteur = compte("auteur@example.com")

    def recent(self, date):
        """Vraie date de traitement, à une minute près : la suite ne date rien de 2000."""
        return date > timezone.now() - timedelta(minutes=1)

    def test_les_dates_envoyees_a_la_creation_sont_ignorees(self):
        response = self.client.post(
            reverse("article-list"),
            {"title": "Article daté par le client", "content": "Contenu d'essai.",
             "created_at": self.DATE_ANCIENNE, "updated_at": self.DATE_ANCIENNE},
            content_type="application/json",
            headers=porteur(self.auteur),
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

        response = self.client.patch(
            reverse("article-detail", args=[article.pk]),
            {"title": "Titre corrigé",
             "created_at": self.DATE_ANCIENNE, "updated_at": self.DATE_ANCIENNE},
            content_type="application/json",
            headers=porteur(self.auteur),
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
        return self.client.post(
            reverse("article-list"), {"title": title, "content": content},
            content_type="application/json", headers=porteur(self.auteur),
        )

    def modifier(self, content):
        return self.client.patch(
            reverse("article-detail", args=[self.article.pk]), {"content": content},
            content_type="application/json", headers=porteur(self.auteur),
        )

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

    def test_l_admin_refuse_aussi_un_contenu_trop_court(self):
        admin = superutilisateur()
        self.client.force_login(admin)

        response = self.client.post(
            reverse("admin:articles_article_add"),
            {"title": "Depuis l'admin", "content": "C" * (LONGUEUR_CONTENU_MIN - 1), "author": admin.pk},
        )

        self.assertEqual(response.status_code, 200)
        self.assertFalse(Article.objects.filter(title="Depuis l'admin").exists())

    def test_l_admin_refuse_aussi_un_contenu_trop_long(self):
        admin = superutilisateur()
        self.client.force_login(admin)

        response = self.client.post(
            reverse("admin:articles_article_add"),
            {"title": "Depuis l'admin", "content": "C" * (LONGUEUR_CONTENU_MAX + 1), "author": admin.pk},
        )

        self.assertEqual(response.status_code, 200)
        self.assertFalse(Article.objects.filter(title="Depuis l'admin").exists())

    def texte_au_maximum_avec_sauts_de_ligne(self):
        """Exactement au maximum, saut de ligne compté pour un caractère."""
        return "C\n" * (LONGUEUR_CONTENU_MAX // 2 - 1) + "CC"

    def test_les_sauts_de_ligne_d_un_envoi_avec_image_comptent_pour_un(self):
        """Un formulaire avec fichier envoie chaque saut de ligne en `\\r\\n`."""
        texte = self.texte_au_maximum_avec_sauts_de_ligne()

        response = self.client.post(
            reverse("article-list"),
            {"title": "Avec image", "content": texte.replace("\n", "\r\n"), "cover": photo()},
            headers=porteur(self.auteur),
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Article.objects.get(title="Avec image").content, texte)

    def test_les_sauts_de_ligne_de_l_admin_comptent_pour_un(self):
        """Le navigateur envoie aussi du `\\r\\n` depuis le champ de l'admin."""
        admin = superutilisateur()
        self.client.force_login(admin)
        texte = self.texte_au_maximum_avec_sauts_de_ligne()

        response = self.client.post(
            reverse("admin:articles_article_add"),
            {
                "title": "Depuis l'admin", "content": texte.replace("\n", "\r\n"),
                "author": admin.pk, "status": Article.Statut.PUBLIE,
            },
        )

        self.assertEqual(response.status_code, 302)
        self.assertEqual(Article.objects.get(title="Depuis l'admin").content, texte)

    def test_un_titre_plus_long_que_le_champ_est_refuse(self):
        response = self.creer("Contenu d'essai.", title="T" * 201)

        self.assertEqual(response.status_code, 400)
        self.assertIn("title", response.json())
        self.assertEqual(self.creer("Contenu d'essai.", title="T" * 200).status_code, 201)


class ArticleCoutDesListesTests(TestCase):
    """Le coût des listes (API, mes articles, admin) ne dépend pas du nombre d'articles : l'auteur est joint, pas relu."""

    def setUp(self):
        # Plusieurs auteurs comme une liste réelle ; un seul ferait tomber le test tout autant.
        self.auteurs = [compte(f"auteur{rang}@example.com") for rang in range(3)]
        self.admin = superutilisateur()

    def rattacher(self, articles):
        """Deux catégories par article : sans elles, le prefetch_related ne se verrait pas."""
        categories = [
            Category.objects.get_or_create(slug=slug, defaults={"name": slug.title()})[0]
            for slug in ("design", "code")
        ]
        Article.categories.through.objects.bulk_create([
            Article.categories.through(article=article, category=categorie)
            for article in articles for categorie in categories
        ])

    def publier(self, nombre):
        """Ajoute `nombre` articles, répartis entre les auteurs."""
        self.rattacher(Article.objects.bulk_create([
            Article(title=f"Article {rang}", content="Contenu.", published_at=timezone.now(),
                    author=self.auteurs[rang % len(self.auteurs)])
            for rang in range(nombre)
        ]))

    def compter(self, url, en_tetes=None):
        """Le nombre de requêtes d'un GET, mesuré plutôt que supposé."""
        with CaptureQueriesContext(connection) as requetes:
            reponse = self.client.get(url, headers=en_tetes)

        self.assertEqual(reponse.status_code, 200)
        return len(requetes)

    def test_chaque_page_de_l_api_coute_autant_a_30_articles_qu_a_3(self):
        """Pleines comme entamée : une référence moins remplie trahit une requête par ligne."""
        url = reverse("article-list")
        self.publier(3)
        reference = self.compter(url)

        self.publier(27)

        suivante = url
        while suivante:
            with self.assertNumQueries(reference):
                suivante = self.client.get(suivante).json()["next"]

    def test_mes_articles_coutent_autant_a_30_articles_qu_a_3(self):
        """Brouillons et publiés mêlés : le statut ne coûte rien de plus par ligne."""
        url = reverse("article-mine")
        auteur = self.auteurs[0]
        en_tetes = porteur(auteur)

        def ajouter(nombre):
            self.rattacher(Article.objects.bulk_create([
                Article(title=f"Article {rang}", content="Contenu.", author=auteur,
                        status=Article.Statut.BROUILLON if rang % 2 else Article.Statut.PUBLIE,
                        published_at=None if rang % 2 else timezone.now())
                for rang in range(nombre)
            ]))

        ajouter(3)
        reference = self.compter(url, en_tetes)

        ajouter(27)

        suivante = url
        while suivante:
            with self.assertNumQueries(reference):
                suivante = self.client.get(suivante, headers=en_tetes).json()["next"]

    def test_la_liste_de_l_admin_coute_autant_a_30_articles_qu_a_3(self):
        # force_login : l'admin n'ouvre ses pages qu'à une session, l'API qu'au JWT.
        self.client.force_login(self.admin)
        url = reverse("admin:articles_article_changelist")
        self.publier(3)
        reference = self.compter(url)

        self.publier(27)

        with self.assertNumQueries(reference):
            self.assertEqual(self.client.get(url).status_code, 200)
