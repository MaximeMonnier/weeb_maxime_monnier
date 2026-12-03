from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from rest_framework.throttling import ScopedRateThrottle

from config.outils_de_test import compte, porteur, superutilisateur

from ..models import Article


class ArticleLecturePubliqueTests(TestCase):
    """Lire n'exige aucun compte, écrire si : les deux moitiés d'IsAuthenticatedOrReadOnly."""

    def setUp(self):
        self.article = Article.objects.create(
            title="Premier article", content="Contenu.", author=compte("auteur@example.com"),
        )

    def test_la_liste_est_ouverte_au_visiteur(self):
        response = self.client.get(reverse("article-list"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["results"]), 1)

    def test_le_detail_est_ouvert_au_visiteur(self):
        response = self.client.get(reverse("article-detail", args=[self.article.pk]))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["title"], "Premier article")

    def test_la_creation_anonyme_est_refusee(self):
        """401 et non 403 : l'en-tête WWW-Authenticate de JWTAuthentication décide du code."""
        response = self.client.post(
            reverse("article-list"),
            {"title": "Article clandestin", "content": "Contenu d'essai."},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 401)
        self.assertEqual(Article.objects.count(), 1)


class ArticleBrouillonTests(TestCase):
    """Un brouillon n'est pas daté ; la date se pose à la première publication, une fois."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")

    def creer(self, statut):
        return Article.objects.create(
            title="Article", content="Contenu.", author=self.auteur, status=statut,
        )

    def test_un_article_publie_a_la_creation_est_date(self):
        article = self.creer(Article.Statut.PUBLIE)

        self.assertIsNotNone(article.published_at)

    def test_un_article_sans_statut_est_publie(self):
        article = Article.objects.create(title="Article", content="Contenu.", author=self.auteur)

        self.assertEqual(article.status, Article.Statut.PUBLIE)
        self.assertIsNotNone(article.published_at)

    def test_un_brouillon_n_est_pas_date(self):
        self.assertIsNone(self.creer(Article.Statut.BROUILLON).published_at)

    def test_la_publication_d_un_brouillon_pose_la_date(self):
        article = self.creer(Article.Statut.BROUILLON)

        article.status = Article.Statut.PUBLIE
        article.save()

        article.refresh_from_db()
        self.assertIsNotNone(article.published_at)

    def test_le_retour_en_brouillon_garde_la_date(self):
        article = self.creer(Article.Statut.PUBLIE)
        date = article.published_at

        article.status = Article.Statut.BROUILLON
        article.save()
        article.status = Article.Statut.PUBLIE
        article.save()

        article.refresh_from_db()
        self.assertEqual(article.published_at, date)

    def test_la_date_envoyee_par_le_client_est_ignoree(self):
        response = self.client.post(
            reverse("article-list"),
            {"title": "Article", "content": "Contenu d'essai.",
             "published_at": "2001-01-01T00:00:00Z"},
            content_type="application/json",
            headers=porteur(self.auteur),
        )

        self.assertEqual(response.status_code, 201)
        article = Article.objects.get(pk=response.json()["id"])
        self.assertGreater(article.published_at.year, 2001)

    def test_l_admin_propose_le_statut(self):
        self.client.force_login(superutilisateur())

        response = self.client.get(reverse("admin:articles_article_add"))

        self.assertContains(response, 'name="status"')

    def test_un_brouillon_est_cree_par_l_api(self):
        response = self.client.post(
            reverse("article-list"),
            {"title": "Article", "content": "Contenu d'essai.", "status": "draft"},
            content_type="application/json",
            headers=porteur(self.auteur),
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["status"], "draft")
        self.assertIsNone(response.json()["published_at"])

    def test_un_brouillon_est_absent_de_la_liste_publique_meme_pour_son_auteur(self):
        brouillon = self.creer(Article.Statut.BROUILLON)
        publie = self.creer(Article.Statut.PUBLIE)

        for en_tetes in (None, porteur(self.auteur)):
            with self.subTest(connecte=en_tetes is not None):
                reponse = self.client.get(reverse("article-list"), headers=en_tetes)

                ids = [article["id"] for article in reponse.json()["results"]]
                self.assertEqual(ids, [publie.pk])
                self.assertNotIn(brouillon.pk, ids)

    def test_le_detail_d_un_brouillon_est_reserve_a_son_auteur(self):
        brouillon = self.creer(Article.Statut.BROUILLON)
        url = reverse("article-detail", args=[brouillon.pk])

        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(
            self.client.get(url, headers=porteur(compte("autre@example.com"))).status_code, 404,
        )
        self.assertEqual(self.client.get(url, headers=porteur(self.auteur)).status_code, 200)

    def test_un_autre_membre_ne_modifie_ni_ne_supprime_un_brouillon(self):
        """404 et non 403 : la réponse ne dit pas qu'un brouillon existe."""
        brouillon = self.creer(Article.Statut.BROUILLON)
        url = reverse("article-detail", args=[brouillon.pk])
        intrus = porteur(compte("autre@example.com"))

        patch = self.client.patch(
            url, {"title": "Détourné"}, content_type="application/json", headers=intrus,
        )
        suppression = self.client.delete(url, headers=intrus)

        self.assertEqual((patch.status_code, suppression.status_code), (404, 404))
        brouillon.refresh_from_db()
        self.assertEqual(brouillon.title, "Article")

    def test_le_visiteur_ne_modifie_ni_ne_supprime_un_brouillon(self):
        """Le 401 du visiteur précède la recherche de l'article : rien ne se révèle non plus."""
        url = reverse("article-detail", args=[self.creer(Article.Statut.BROUILLON).pk])

        patch = self.client.patch(url, {"title": "Détourné"}, content_type="application/json")
        suppression = self.client.delete(url)

        self.assertEqual((patch.status_code, suppression.status_code), (401, 401))

    def test_l_auteur_modifie_et_supprime_son_brouillon(self):
        brouillon = self.creer(Article.Statut.BROUILLON)
        url = reverse("article-detail", args=[brouillon.pk])

        patch = self.client.patch(
            url, {"title": "Retouché"}, content_type="application/json",
            headers=porteur(self.auteur),
        )
        suppression = self.client.delete(url, headers=porteur(self.auteur))

        self.assertEqual((patch.status_code, suppression.status_code), (200, 204))
        self.assertFalse(Article.objects.filter(pk=brouillon.pk).exists())

    def test_la_publication_par_l_api_pose_la_date(self):
        brouillon = self.creer(Article.Statut.BROUILLON)

        response = self.client.patch(
            reverse("article-detail", args=[brouillon.pk]), {"status": "published"},
            content_type="application/json", headers=porteur(self.auteur),
        )

        self.assertEqual(response.status_code, 200)
        self.assertIsNotNone(response.json()["published_at"])
        self.assertIn(
            brouillon.pk,
            [a["id"] for a in self.client.get(reverse("article-list")).json()["results"]],
        )


class MesArticlesTests(TestCase):
    """mine/ : tous les articles de l'auteur connecté, brouillons compris, et aucun autre."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")
        self.autre = compte("autre@example.com")
        self.brouillon = Article.objects.create(
            title="Brouillon", content="Contenu du brouillon.", author=self.auteur,
            status=Article.Statut.BROUILLON,
        )
        self.publie = Article.objects.create(
            title="Publié", content="Contenu publié.", author=self.auteur,
        )
        Article.objects.create(
            title="D'un autre", content="Contenu.", author=self.autre,
            status=Article.Statut.BROUILLON,
        )
        Article.objects.create(title="Publié d'un autre", content="Contenu.", author=self.autre)

    def test_le_visiteur_n_a_pas_de_liste(self):
        self.assertEqual(self.client.get(reverse("article-mine")).status_code, 401)

    def test_la_liste_rend_les_articles_de_l_auteur_seul_avec_leur_statut(self):
        response = self.client.get(reverse("article-mine"), headers=porteur(self.auteur))

        self.assertEqual(response.status_code, 200)
        resultats = response.json()["results"]
        self.assertEqual(response.json()["count"], 2)
        self.assertEqual(
            {(a["id"], a["status"]) for a in resultats},
            {(self.brouillon.pk, "draft"), (self.publie.pk, "published")},
        )
        for article in resultats:
            self.assertIn("excerpt", article)
            self.assertNotIn("content", article)
        brouillon = next(a for a in resultats if a["id"] == self.brouillon.pk)
        self.assertEqual(brouillon["excerpt"], "Contenu du brouillon.")
        self.assertIsNone(brouillon["published_at"])

    def test_un_autre_membre_ne_voit_que_les_siens(self):
        response = self.client.get(reverse("article-mine"), headers=porteur(self.autre))

        self.assertEqual(
            {a["title"] for a in response.json()["results"]}, {"D'un autre", "Publié d'un autre"},
        )


class ArticleProprieteTests(TestCase):
    """L'auteur vient du jeton et jamais du corps ; lui seul modifie et supprime."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")
        self.intrus = compte("intrus@example.com")
        self.article = Article.objects.create(
            title="Article de l'auteur", content="Contenu.", author=self.auteur,
        )
        self.url = reverse("article-detail", args=[self.article.pk])

    def test_l_auteur_envoye_par_le_client_est_ignore(self):
        """perform_create impose l'auteur ; le champ en lecture seule n'en tient que la forme."""
        response = self.client.post(
            reverse("article-list"),
            {"title": "Article signé d'un autre", "content": "Contenu d'essai.",
             "author": self.intrus.pk},
            content_type="application/json",
            headers=porteur(self.auteur),
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["author"], self.auteur.public_name)
        self.assertEqual(Article.objects.get(pk=response.json()["id"]).author, self.auteur)

    def test_l_auteur_ne_cede_pas_son_article_par_une_modification(self):
        """Sans perform_update, seul le champ en lecture seule empêche de signer pour un autre."""
        response = self.client.patch(
            self.url, {"title": "Titre corrigé", "author": self.intrus.pk},
            content_type="application/json", headers=porteur(self.auteur),
        )

        self.assertEqual(response.status_code, 200)
        self.article.refresh_from_db()
        self.assertEqual(self.article.author, self.auteur)

    def test_l_auteur_modifie_son_article(self):
        response = self.client.patch(
            self.url, {"title": "Titre corrigé"},
            content_type="application/json", headers=porteur(self.auteur),
        )

        self.assertEqual(response.status_code, 200)
        self.article.refresh_from_db()
        self.assertEqual(self.article.title, "Titre corrigé")

    def test_l_auteur_supprime_son_article(self):
        response = self.client.delete(self.url, headers=porteur(self.auteur))

        self.assertEqual(response.status_code, 204)
        self.assertFalse(Article.objects.filter(pk=self.article.pk).exists())

    def test_un_autre_membre_ne_modifie_rien(self):
        for methode, corps in (
            ("patch", {"title": "Titre détourné"}),
            ("put", {"title": "Titre détourné", "content": "Contenu détourné."}),
        ):
            with self.subTest(methode=methode):
                response = getattr(self.client, methode)(
                    self.url, corps,
                    content_type="application/json", headers=porteur(self.intrus),
                )

                self.assertEqual(response.status_code, 403)

        self.article.refresh_from_db()
        self.assertEqual(self.article.title, "Article de l'auteur")

    def test_un_autre_membre_ne_supprime_rien(self):
        response = self.client.delete(self.url, headers=porteur(self.intrus))

        self.assertEqual(response.status_code, 403)
        self.assertTrue(Article.objects.filter(pk=self.article.pk).exists())


class ArticleEstAuteurTests(TestCase):
    """Le détail dit au lecteur s'il a écrit l'article ; la liste ne le dit à personne."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")
        self.article = Article.objects.create(
            title="Article de l'auteur", content="Contenu.", author=self.auteur,
        )
        self.url = reverse("article-detail", args=[self.article.pk])

    def test_le_visiteur_n_est_pas_l_auteur(self):
        self.assertIs(self.client.get(self.url).json()["is_author"], False)

    def test_un_autre_membre_n_est_pas_l_auteur(self):
        response = self.client.get(self.url, headers=porteur(compte("autre@example.com")))

        self.assertIs(response.json()["is_author"], False)

    def test_l_auteur_se_reconnait(self):
        response = self.client.get(self.url, headers=porteur(self.auteur))

        self.assertIs(response.json()["is_author"], True)

    def test_la_reponse_a_la_modification_de_l_auteur_le_reconnait(self):
        response = self.client.patch(
            self.url, {"title": "Titre modifié"},
            content_type="application/json", headers=porteur(self.auteur),
        )

        self.assertEqual(response.status_code, 200)
        self.assertIs(response.json()["is_author"], True)


class ArticleQuotaEcritureTests(TestCase):
    """Les écritures sont comptées par compte ; la lecture et la suppression ne le sont pas."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")
        # Le compteur vit dans un cache de processus, que rien ne vide entre deux tests.
        cache.clear()

    def creer(self, auteur):
        return self.client.post(
            reverse("article-list"),
            {"title": "Essai", "content": "Contenu d'essai."},
            content_type="application/json",
            headers=porteur(auteur),
        )

    @patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"article_write": "20/hour"})
    def test_la_vingt_et_unieme_ecriture_est_refusee(self):
        for _ in range(20):
            self.assertEqual(self.creer(self.auteur).status_code, 201)

        self.assertEqual(self.creer(self.auteur).status_code, 429)
        article = Article.objects.first()
        modification = self.client.patch(
            reverse("article-detail", args=[article.pk]),
            {"title": "Retouche"},
            content_type="application/json",
            headers=porteur(self.auteur),
        )
        self.assertEqual(modification.status_code, 429)

    @patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"article_write": "1/hour"})
    def test_le_quota_epuise_laisse_lire_et_supprimer(self):
        self.creer(self.auteur)
        self.assertEqual(self.creer(self.auteur).status_code, 429)
        article = Article.objects.get()

        self.assertEqual(self.client.get(reverse("article-list")).status_code, 200)
        self.assertEqual(
            self.client.get(reverse("article-detail", args=[article.pk])).status_code, 200,
        )
        self.assertEqual(
            self.client.delete(
                reverse("article-detail", args=[article.pk]), headers=porteur(self.auteur),
            ).status_code,
            204,
        )

    @patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"article_write": "1/hour"})
    def test_le_quota_est_compte_par_compte(self):
        self.creer(self.auteur)
        self.assertEqual(self.creer(self.auteur).status_code, 429)

        self.assertEqual(self.creer(compte("autre@example.com")).status_code, 201)
