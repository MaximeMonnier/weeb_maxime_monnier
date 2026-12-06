"""Visiteur, inscrit non validé, membre validé et auteur, sur chaque route de l'API."""

from django.conf import settings
from django.test import SimpleTestCase, TestCase
from django.urls import URLResolver, get_resolver, resolve, reverse

from articles.models import Article
from comments.models import Comment
from config.outils_de_test import compte, porteur


PUBLIC, CONNECTE, AUTEUR = "public", "connecté", "auteur"

# Le tableau du rapport technique, § « Gestion des permissions » : une route ajoutée sans sa ligne ici fait tomber un test.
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


def noms_des_routes_de_l_api(motifs=None, prefixe=""):
    """Le nom de chaque route montée sous api/, lu dans le routage réel."""
    for motif in get_resolver().url_patterns if motifs is None else motifs:
        chemin = prefixe + str(motif.pattern)
        if isinstance(motif, URLResolver):
            yield from noms_des_routes_de_l_api(motif.url_patterns, chemin)
        elif chemin.startswith("api/"):
            yield motif.name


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
                    self.assertNotIn(code, (401, 403))
                else:
                    self.assertEqual(code, code_refus)

    def test_chaque_route_de_l_api_figure_dans_la_matrice(self):
        self.assertEqual(set(noms_des_routes_de_l_api()), {nom for _, nom, _ in MATRICE})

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
    """Chaque endpoint sous quota porte son scope, et chaque scope a son taux."""

    def test_chaque_endpoint_sous_quota_porte_son_scope(self):
        taux = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
        # Les arguments ne servent qu'à reverse() : resolve() n'interroge pas la base.
        for nom_de_route, (scope, args) in {
            "login": ("login", []),
            "register": ("register", []),
            "password-reset": ("password_reset", []),
            "password-reset-confirm": ("password_reset_confirm", []),
            "password-change": ("password_change", []),
            "account-delete": ("account_delete", []),
            "contact": ("contact", []),
            "article-list": ("article_write", []),
            "article-comments": ("comment_write", [1]),
        }.items():
            with self.subTest(route=nom_de_route):
                vue = resolve(reverse(nom_de_route, args=args)).func
                self.assertEqual(getattr(vue.cls, "throttle_scope", None), scope)
                # Un scope sans taux fait répondre 500 : une clé renommée dans base.py se voit ici.
                self.assertIn(scope, taux)
