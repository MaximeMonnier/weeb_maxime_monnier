import time

from django.test import SimpleTestCase, TestCase

from config.outils_de_test import compte

from ..models import Article
from ..texte import texte_brut


class TexteBrutTests(SimpleTestCase):
    def test_les_marques_markdown_disparaissent(self):
        contenu = "## Titre\n\n__gras__ et _italique_, [un lien](https://exemple.fr)\n\n- un\n- deux"

        self.assertEqual(texte_brut(contenu), "Titre gras et italique, un lien un deux")

    def test_les_entites_sont_decodees_et_les_balises_ecrites_restent_du_texte(self):
        """Comme au détail : react-markdown sans rehype-raw affiche le HTML écrit, il ne l'interprète pas."""
        self.assertEqual(texte_brut("<b>Tom</b> &amp; Jerry"), "<b>Tom</b> & Jerry")

    def test_une_balise_citee_dans_la_phrase_est_gardee(self):
        self.assertIn("<div>", texte_brut("Utilisez la balise <div> pour **grouper**."))

    def test_une_liste_garde_ses_mots_separes(self):
        self.assertEqual(texte_brut("Intro :\n- un\n- deux"), "Intro : un deux")

    def test_le_cout_reste_lineaire_sur_un_contenu_pathologique(self):
        """save() convertit chaque contenu : un analyseur quadratique bloquerait un worker."""
        debut = time.perf_counter()
        texte_brut("[](" * 6666)

        self.assertLess(time.perf_counter() - debut, 1)


class TexteDeLArticleTests(TestCase):
    def test_save_pose_le_texte_brut(self):
        article = Article.objects.create(title="T", content="**gras** du texte", author=compte())

        article.refresh_from_db()
        self.assertEqual(article.texte, "gras du texte")
