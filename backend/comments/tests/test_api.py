from datetime import timedelta
from unittest.mock import patch

from django.core.cache import cache
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from rest_framework.throttling import ScopedRateThrottle

from articles.models import Article
from config.outils_de_test import compte, porteur

from ..models import LONGUEUR_COMMENTAIRE_MAX, LONGUEUR_COMMENTAIRE_MIN, Comment
from ..views import ArticleCommentsView
from .outils import commenter


class CommentairesApiTests(TestCase):
    def setUp(self):
        self.auteur = compte("auteur@example.com", first_name="Ada", last_name="Lovelace")
        self.membre = compte("membre@example.com")
        self.article = Article.objects.create(title="Article", content="Un contenu.", author=self.auteur)
        # Le compteur du quota vit dans un cache de processus, que rien ne vide entre deux tests.
        cache.clear()

    def url(self, article=None):
        return reverse("article-comments", args=[(article or self.article).pk])

    def ecrire(self, user, corps=None, article=None):
        return self.client.post(
            self.url(article),
            corps or {"content": "Bel article."},
            content_type="application/json",
            headers=porteur(user),
        )

    def brouillon(self):
        return Article.objects.create(
            title="Brouillon", content="Un contenu.", author=self.auteur, status=Article.Statut.BROUILLON,
        )


class LectureTests(CommentairesApiTests):
    def test_le_visiteur_lit_une_page_sans_les_masques_du_plus_ancien_au_plus_recent(self):
        recent = commenter(self.article, self.auteur, "Le plus récent")
        ancien = commenter(self.article, self.auteur, "Le plus ancien")
        commenter(self.article, self.auteur, "Masqué", is_hidden=True)
        # L'ordre suit la date, pas l'id : l'ancien a été créé en second.
        Comment.objects.filter(pk=recent.pk).update(created_at=ancien.created_at + timedelta(minutes=1))

        response = self.client.get(self.url())

        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.data), {"count", "next", "previous", "results"})
        self.assertEqual(response.data["count"], 2)
        self.assertEqual([c["id"] for c in response.data["results"]], [ancien.pk, recent.pk])

    def test_l_auteur_est_rendu_par_son_nom_public_sans_email(self):
        commenter(self.article, self.auteur)

        response = self.client.get(self.url())

        commentaire = response.data["results"][0]
        self.assertEqual(set(commentaire), {"id", "content", "author", "created_at"})
        self.assertEqual(commentaire["author"], "Ada Lovelace")
        self.assertNotIn("auteur@example.com", response.content.decode())

    def test_la_liste_coute_autant_a_30_commentaires_qu_a_3(self):
        """L'auteur est joint, pas relu ligne par ligne."""
        def ajouter(nombre):
            Comment.objects.bulk_create([
                Comment(article=self.article, author=compte(f"lecteur{rang}-{nombre}@example.com"), content="Merci !")
                for rang in range(nombre)
            ])

        ajouter(3)
        with CaptureQueriesContext(connection) as requetes:
            self.assertEqual(self.client.get(self.url()).status_code, 200)
        reference = len(requetes)

        ajouter(27)

        with self.assertNumQueries(reference):
            self.assertEqual(self.client.get(self.url()).data["count"], 30)

    def test_les_vues_ne_lisent_ni_le_contenu_ni_le_texte_de_l_article(self):
        """Lister, commenter et modérer n'ont besoin que de l'identité et de l'auteur de l'article."""
        commentaire = commenter(self.article, self.membre)

        with CaptureQueriesContext(connection) as requetes:
            lecture = self.client.get(self.url())
            creation = self.ecrire(self.membre)
            moderation = self.client.patch(
                reverse("comment-detail", args=[commentaire.pk]), {"is_hidden": True},
                content_type="application/json", headers=porteur(self.auteur),
            )

        self.assertEqual(
            [reponse.status_code for reponse in (lecture, creation, moderation)], [200, 201, 200],
        )
        sql = " ".join(requete["sql"] for requete in requetes)
        self.assertIn('"articles_article"', sql)
        for colonne in ('"articles_article"."content"', '"articles_article"."texte"'):
            self.assertNotIn(colonne, sql)

    def test_les_commentaires_d_un_autre_article_ne_sortent_pas(self):
        autre = Article.objects.create(title="Autre", content="Un contenu.", author=self.auteur)
        commenter(autre, self.auteur)

        self.assertEqual(self.client.get(self.url()).data["count"], 0)


class EcritureTests(CommentairesApiTests):
    def test_le_membre_ecrit_un_commentaire_auteur_et_article_fixes_par_le_serveur(self):
        autre = Article.objects.create(title="Autre", content="Un contenu.", author=self.auteur)

        response = self.ecrire(
            self.membre, {"content": "Bel article.", "author": self.auteur.pk, "article": autre.pk},
        )

        self.assertEqual(response.status_code, 201)
        commentaire = Comment.objects.get()
        self.assertEqual(commentaire.author, self.membre)
        self.assertEqual(commentaire.article, self.article)
        self.assertEqual(response.data["author"], self.membre.public_name)

    def test_un_texte_hors_des_bornes_est_refuse_sous_content(self):
        for longueur in (LONGUEUR_COMMENTAIRE_MIN - 1, LONGUEUR_COMMENTAIRE_MAX + 1):
            with self.subTest(longueur=longueur):
                response = self.ecrire(self.membre, {"content": "a" * longueur})

                self.assertEqual(response.status_code, 400)
                self.assertIn("content", response.data)
                self.assertFalse(Comment.objects.exists())

    def test_un_texte_aux_bornes_est_accepte(self):
        for longueur in (LONGUEUR_COMMENTAIRE_MIN, LONGUEUR_COMMENTAIRE_MAX):
            with self.subTest(longueur=longueur):
                self.assertEqual(self.ecrire(self.membre, {"content": "a" * longueur}).status_code, 201)

    def ecrire_apres(self, changement):
        """Écrit un commentaire ; `changement` passe entre la lecture de l'article et l'insertion."""
        initial = ArticleCommentsView.initial

        def initial_puis_changement(vue, *args, **kwargs):
            initial(vue, *args, **kwargs)
            changement()

        with patch.object(ArticleCommentsView, "initial", initial_puis_changement):
            return self.ecrire(self.membre)

    def test_un_article_disparu_ou_repasse_en_brouillon_rend_404(self):
        """404 sous verrou : ni clé étrangère en 500, ni commentaire posé sous le brouillon d'un autre."""
        article = Article.objects.filter(pk=self.article.pk)
        for nom, changement in (
            ("brouillon", lambda: article.update(status=Article.Statut.BROUILLON)),
            ("supprimé", article.delete),
        ):
            with self.subTest(nom):
                article.update(status=Article.Statut.PUBLIE)

                self.assertEqual(self.ecrire_apres(changement).status_code, 404)
                self.assertFalse(Comment.objects.exists())


class BrouillonTests(CommentairesApiTests):
    def test_le_brouillon_d_un_autre_repond_404_en_lecture_et_en_ecriture(self):
        brouillon = self.brouillon()
        commenter(brouillon, self.auteur)

        lecture = self.client.get(self.url(brouillon), headers=porteur(self.membre))
        # Corps invalide exprès : un 400 trahirait que la validation passe avant l'article.
        ecriture = self.ecrire(self.membre, {"content": "a"}, article=brouillon)

        self.assertEqual(lecture.status_code, 404)
        self.assertEqual(ecriture.status_code, 404)
        self.assertEqual(Comment.objects.count(), 1)

    def test_l_auteur_lit_et_commente_son_brouillon(self):
        brouillon = self.brouillon()

        ecriture = self.ecrire(self.auteur, article=brouillon)
        lecture = self.client.get(self.url(brouillon), headers=porteur(self.auteur))

        self.assertEqual(ecriture.status_code, 201)
        self.assertEqual(lecture.data["count"], 1)


class QuotaTests(CommentairesApiTests):
    @patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"comment_write": "1/hour"})
    def test_la_creation_au_dela_du_quota_est_refusee_la_lecture_reste_libre(self):
        self.assertEqual(self.ecrire(self.membre).status_code, 201)

        self.assertEqual(self.ecrire(self.membre).status_code, 429)
        self.assertEqual(self.client.get(self.url(), headers=porteur(self.membre)).status_code, 200)
