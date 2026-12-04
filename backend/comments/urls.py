from django.urls import path

from .views import ArticleCommentsView

urlpatterns = [
    path("articles/<int:article_pk>/comments/", ArticleCommentsView.as_view(), name="article-comments"),
]
