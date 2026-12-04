from datetime import timedelta

from django.conf import settings
from django.db import connection
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.request import Request
from rest_framework.test import APIRequestFactory

from config.outils_de_test import compte, porteur

from ..models import Article
from ..views import LONGUEUR_RECHERCHE_MAX, ArticleViewSet
from .outils import article_date


class ArticleRechercheTests(TestCase):
    """`?q=` filtre les listes par plein texte français, du plus pertinent au moins pertinent."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")

    def article(self, titre, contenu="Un contenu sans rapport.", jours=0, **champs):
        return article_date(
            timezone.now() - timedelta(days=jours),
            title=titre, content=contenu, author=self.auteur, **champs,
        )

    def chercher(self, q):
        response = self.client.get(reverse("article-list"), {"q": q})

        self.assertEqual(response.status_code, 200)
        return [article["title"] for article in response.json()["results"]]

    def test_la_racine_francaise_trouve_le_pluriel(self):
        self.article("Les formulaires accessibles")
        self.article("La typographie du web")

        self.assertEqual(self.chercher("formulaire"), ["Les formulaires accessibles"])

    def test_le_titre_passe_avant_le_contenu(self):
        """L'article au mot dans le titre, plus ancien, devance celui qui ne l'a que dans son texte."""
        self.article("Les formulaires accessibles", jours=5)
        self.article("Un autre sujet", "Ce texte parle de formulaires en passant.", jours=0)

        self.assertEqual(self.chercher("formulaire"), ["Les formulaires accessibles", "Un autre sujet"])

    def test_un_brouillon_n_est_jamais_trouve_par_un_autre(self):
        self.article("Formulaires en chantier", status=Article.Statut.BROUILLON)
        self.article("Formulaires publiés")

        self.assertEqual(self.chercher("formulaires"), ["Formulaires publiés"])

    def test_un_caractere_nul_ne_fait_pas_lever_la_base(self):
        """psycopg refuse le NUL : sans le retrait, une 500 par requête anonyme."""
        self.article("Les formulaires accessibles")

        self.assertEqual(self.chercher("formu\x00laire"), ["Les formulaires accessibles"])

    def test_la_syntaxe_du_visiteur_ne_fait_jamais_lever_la_base(self):
        """websearch lit guillemets et exclusions sans erreur : le mode raw répondrait 500 dès deux mots."""
        self.article("Les formulaires accessibles")
        self.article("Les formulaires et la typographie")

        for q, attendu in (
            ("formulaires accessibles", ["Les formulaires accessibles"]),
            ('"formulaires accessibles"', ["Les formulaires accessibles"]),
            ("formulaires -typographie", ["Les formulaires accessibles"]),
            ('"formulaires accessibles', ["Les formulaires accessibles"]),
            ("formulaires & | ! ( :", ["Les formulaires et la typographie", "Les formulaires accessibles"]),
        ):
            with self.subTest(q=q):
                self.assertEqual(sorted(self.chercher(q)), sorted(attendu))

    def test_un_q_trop_long_est_tronque(self):
        """Le « or » au-delà de la borne ne compte plus : sans troncature, l'article serait trouvé."""
        self.article("Les formulaires accessibles")

        self.assertEqual(self.chercher("a" * LONGUEUR_RECHERCHE_MAX + " or formulaires"), [])

    def test_mes_articles_se_cherchent_brouillons_compris(self):
        self.article("Formulaires en chantier", status=Article.Statut.BROUILLON)
        self.article("Formulaires publiés")
        self.article("Typographie du web")

        response = self.client.get(reverse("article-mine"), {"q": "formulaires"}, headers=porteur(self.auteur))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            sorted(article["title"] for article in response.json()["results"]),
            ["Formulaires en chantier", "Formulaires publiés"],
        )

    def test_a_rang_et_date_egaux_la_page_suivante_reprend_ou_la_premiere_s_arrete(self):
        """Seul l'id départage : sans Meta.ordering derrière le rang, un article paraît deux fois."""
        taille = settings.REST_FRAMEWORK["PAGE_SIZE"]
        for numero in range(taille + 3):
            self.article(f"Formulaire {numero}")
        Article.objects.update(created_at=timezone.now())
        attendu = list(Article.objects.order_by("-created_at", "-id").values_list("id", flat=True))

        premiere = self.client.get(reverse("article-list"), {"q": "formulaire"}).json()
        seconde = self.client.get(premiere["next"]).json()

        self.assertEqual([a["id"] for a in premiere["results"]], attendu[:taille])
        self.assertEqual([a["id"] for a in seconde["results"]], attendu[taille:])

    def test_la_recherche_emploie_l_index(self):
        """L'index n'est choisi que si l'expression de la vue est celle de l'index.

        Sans la jointure de l'auteur : avec elle, le plan dépend des statistiques de la base.
        """
        self.article("Les formulaires accessibles")
        vue = ArticleViewSet(action="list", request=Request(APIRequestFactory().get("/", {"q": "formulaire"})))

        with connection.cursor() as curseur:
            curseur.execute("SET LOCAL enable_seqscan = off")
        requete = vue.get_queryset().select_related(None)
        plan = requete.explain()

        self.assertIn("article_recherche_idx", plan)
        # Le vecteur sert au filtre et au tri : le renvoyer ferait voyager les mots de chaque article.
        self.assertEqual(set(requete.query.annotation_select), {"excerpt", "excerpt_truncated"})
