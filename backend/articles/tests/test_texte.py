from django.test import SimpleTestCase, TestCase

from config.outils_de_test import compte

from ..models import Article
from ..texte import texte_brut


class TexteBrutTests(SimpleTestCase):
    def test_les_marques_markdown_disparaissent(self):
        contenu = "## Titre\n\n__gras__ et _italique_, [un lien](https://exemple.fr)\n\n- un\n- deux"

        self.assertEqual(texte_brut(contenu), "Titre gras et italique, un lien un deux")

    def test_les_entites_sont_decodees_et_les_balises_retirees(self):
        self.assertEqual(texte_brut("<b>Tom</b> &amp; Jerry"), "Tom & Jerry")

    def test_un_contenu_que_strip_tags_refuse_rend_un_texte_vide(self):
        contenu = '<p title="' + "<a" * 600 + '">x</p>'

        self.assertEqual(texte_brut(contenu), "")


class TexteDeLArticleTests(TestCase):
    def test_save_pose_le_texte_brut(self):
        article = Article.objects.create(title="T", content="**gras** du texte", author=compte())

        article.refresh_from_db()
        self.assertEqual(article.texte, "gras du texte")
