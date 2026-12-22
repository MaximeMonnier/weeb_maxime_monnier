from urllib.parse import urlsplit

from django.conf import settings
from django.contrib.sitemaps import Sitemap

from .models import Article


class ArticlesSitemap(Sitemap):
    """Les articles publiés, aux adresses du site public (le front), pas à celles de l'API."""

    def items(self):
        return Article.objects.publies().only("pk", "updated_at")

    def lastmod(self, article):
        return article.updated_at

    # Recopie CHEMINS.article de frontend/src/lib/navigation.ts : le changer là, le changer ici.
    def location(self, article):
        return f"/articles/{article.pk}"

    # Hôte et protocole viennent de FRONTEND_URL : l'en-tête Host du client ne décide jamais des adresses publiées.
    @property
    def protocol(self):
        return urlsplit(settings.FRONTEND_URL).scheme

    def get_domain(self, site=None):
        return urlsplit(settings.FRONTEND_URL).netloc
