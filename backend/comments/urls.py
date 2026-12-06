from django.urls import path

from .views import ArticleCommentsView, CommentModerationView

urlpatterns = [
    path("articles/<int:article_pk>/comments/", ArticleCommentsView.as_view(), name="article-comments"),
    path("comments/<int:pk>/", CommentModerationView.as_view(), name="comment-detail"),
]
