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
