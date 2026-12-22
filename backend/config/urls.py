from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.contrib.sitemaps.views import sitemap
from django.urls import path, include

from articles.sitemaps import ArticlesSitemap

from .views import health

urlpatterns = [
    path("admin/", admin.site.urls),
    # Hors de api/ : le nginx du serveur ne relaie que /api/ et /admin/, la sonde reste interne.
    path("health/", health, name="health"),
    path("api/auth/", include("accounts.urls")),
    path("api/", include("articles.urls")),
    path("api/", include("comments.urls")),
    path("api/", include("contact.urls")),
    # Vue Django nue, hors DRF : le XML n'est pas du JSON, et le défaut IsAuthenticated ne s'y applique pas.
    path("api/sitemap-articles.xml", sitemap, {"sitemaps": {"articles": ArticlesSitemap}}, name="sitemap-articles"),
]

# static() ne rend rien hors DEBUG : en production, le nginx du front sert /media/.
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
