from datetime import timedelta

from django.db import connection
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.request import Request
from rest_framework.test import APIRequestFactory

from config.outils_de_test import compte

from ..models import Article
from ..views import ArticleViewSet


class ArticleRechercheTests(TestCase):
    """`?q=` filtre la liste publique par plein texte français, du plus pertinent au moins pertinent."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")

    def article(self, titre, contenu="Un contenu sans rapport.", jours=0, **champs):
        """Un article daté de `jours` jours en arrière : auto_now_add écrase la date passée à create()."""
        article = Article.objects.create(title=titre, content=contenu, author=self.auteur, **champs)
        Article.objects.filter(pk=article.pk).update(created_at=timezone.now() - timedelta(days=jours))
        return article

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

    def test_un_q_vide_rend_la_liste_ordinaire(self):
        for titre, jours in (("Intermédiaire", 1), ("Ancien", 2), ("Récent", 0)):
            self.article(titre, jours=jours)

        self.assertEqual(self.chercher(" "), ["Récent", "Intermédiaire", "Ancien"])

    def test_la_recherche_emploie_l_index(self):
        """L'index n'est choisi que si l'expression de la vue est celle de l'index.

        Sans la jointure de l'auteur : avec elle, le plan dépend des statistiques de la base.
        """
        self.article("Les formulaires accessibles")
        vue = ArticleViewSet(action="list", request=Request(APIRequestFactory().get("/", {"q": "formulaire"})))

        with connection.cursor() as curseur:
            curseur.execute("SET LOCAL enable_seqscan = off")
        plan = vue.get_queryset().select_related(None).explain()

        self.assertIn("article_recherche_idx", plan)
