"""Visiteur, inscrit non validé, membre validé et auteur, sur chaque route de l'API."""

from django.conf import settings
from django.test import SimpleTestCase, TestCase
from django.urls import URLResolver, get_resolver, resolve, reverse

from articles.models import Article
from comments.models import Comment
from config.outils_de_test import compte, porteur


PUBLIC, CONNECTE, AUTEUR = "public", "connecté", "auteur"

# Le tableau du rapport technique, § « Gestion des permissions » : une route ou une méthode ajoutée sans sa ligne ici fait tomber un test.
MATRICE = [
    ("post", "register", PUBLIC),
    ("post", "login", PUBLIC),
    ("post", "login-refresh", PUBLIC),
    ("post", "logout", PUBLIC),
    ("post", "password-reset", PUBLIC),
    ("post", "password-reset-confirm", PUBLIC),
    ("post", "password-change", CONNECTE),
    ("delete", "account-delete", CONNECTE),
    ("get", "article-list", PUBLIC),
    ("post", "article-list", CONNECTE),
    ("get", "article-mine", CONNECTE),
    ("get", "article-detail", PUBLIC),
    ("put", "article-detail", AUTEUR),
    ("patch", "article-detail", AUTEUR),
    ("delete", "article-detail", AUTEUR),
    ("get", "article-comments", PUBLIC),
    ("post", "article-comments", CONNECTE),
    ("patch", "comment-detail", AUTEUR),
    ("get", "category-list", PUBLIC),
    ("post", "contact", PUBLIC),
    ("get", "api-root", CONNECTE),
]


def routes_de_l_api(motifs=None, prefixe=""):
    """Chaque route montée sous api/, lue dans le routage réel."""
    for motif in get_resolver().url_patterns if motifs is None else motifs:
        chemin = prefixe + str(motif.pattern)
        if isinstance(motif, URLResolver):
            yield from routes_de_l_api(motif.url_patterns, chemin)
        elif chemin.startswith("api/"):
            yield motif


def methodes_de(route):
    """Les méthodes que sert la vue : ses `actions` pour un ViewSet, sinon celles que sa classe définit."""
    vue = route.callback
    noms = getattr(vue, "actions", None) or [m for m in vue.cls.http_method_names if hasattr(vue.cls, m)]
    return set(noms) - {"head", "options", "trace"}


class ControleDAccesTests(TestCase):
    """Visiteur, inscrit non validé, membre validé et auteur, sur chaque route de l'API."""

    def setUp(self):
        self.auteur = compte("auteur@example.com")
        self.membre = compte("membre@example.com")
        # Un compte en attente n'a pas de jeton : celui-ci date d'avant sa suspension par l'admin.
        non_valide = compte("attente@example.com")
        self.porteur_non_valide = porteur(non_valide)
        non_valide.is_active = False
        non_valide.save()

    def appeler(self, methode, nom, en_tetes=None):
        # Un article neuf à chaque appel : un DELETE passé ne change pas le code du suivant.
        if nom in ("article-detail", "article-comments"):
            article = Article.objects.create(title="T", content="C", author=self.auteur)
            url = reverse(nom, args=[article.pk])
        elif nom == "comment-detail":
            # Écrit par le membre sous l'article de l'auteur : bien qu'auteur du commentaire, il ne peut pas le masquer.
            article = Article.objects.create(title="T", content="C", author=self.auteur)
            commentaire = Comment.objects.create(article=article, author=self.membre, content="Bravo.")
            url = reverse(nom, args=[commentaire.pk])
        else:
            url = reverse(nom)
        # Corps vide exprès : un 400 dit que la permission a laissé passer.
        return getattr(self.client, methode)(
            url, {}, content_type="application/json", headers=en_tetes
        )

    def verifier(self, en_tetes, ouvertes, code_refus=None):
        for methode, nom, acces in MATRICE:
            with self.subTest(methode=methode, route=nom, acces=acces):
                code = self.appeler(methode, nom, en_tetes).status_code
                if acces in ouvertes:
                    self.assertNotIn(code, (401, 403, 404, 405))
                    self.assertLess(code, 500)
                else:
                    self.assertEqual(code, code_refus)

    def test_chaque_methode_de_chaque_route_figure_dans_la_matrice(self):
        # Au premier GET, DRF ajoute `head` aux actions partagées : fait ici, le relevé ne dépend pas de l'ordre des tests.
        self.client.get(reverse("article-list"))

        self.assertEqual(
            {(methode, route.name) for route in routes_de_l_api() for methode in methodes_de(route)},
            {(methode, nom) for methode, nom, _ in MATRICE},
        )

    def test_le_visiteur_n_ouvre_que_les_routes_publiques(self):
        self.verifier(None, ouvertes={PUBLIC}, code_refus=401)

    def test_l_inscrit_non_valide_n_ouvre_aucune_route_protegee(self):
        # Sans jeton il est un visiteur : ses routes publiques sont celles du test précédent.
        for methode, nom, acces in MATRICE:
            if acces != PUBLIC:
                with self.subTest(methode=methode, route=nom):
                    code = self.appeler(methode, nom, self.porteur_non_valide).status_code
                    self.assertEqual(code, 401)

    def test_le_membre_valide_ouvre_tout_sauf_l_article_d_un_autre(self):
        self.verifier(porteur(self.membre), ouvertes={PUBLIC, CONNECTE}, code_refus=403)

    def test_l_auteur_ouvre_toutes_les_routes(self):
        self.verifier(porteur(self.auteur), ouvertes={PUBLIC, CONNECTE, AUTEUR})


class ThrottleScopeTests(SimpleTestCase):
    """Les deux routes sous quota sans test de 429 dans leur app portent leur scope, et ce scope a son taux."""

    def test_chaque_endpoint_sous_quota_porte_son_scope(self):
        taux = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
        for nom_de_route, scope in {
            "register": "register",
            "password-reset": "password_reset",
        }.items():
            with self.subTest(route=nom_de_route):
                vue = resolve(reverse(nom_de_route)).func
                self.assertEqual(getattr(vue.cls, "throttle_scope", None), scope)
                # Un scope sans taux fait répondre 500 : une clé renommée dans base.py se voit ici.
                self.assertIn(scope, taux)
