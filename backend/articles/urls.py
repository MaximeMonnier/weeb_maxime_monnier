from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import ArticleViewSet, CategoryListView

router = DefaultRouter()
router.register(r"articles", ArticleViewSet, basename="article")

urlpatterns = [
    path("categories/", CategoryListView.as_view(), name="category-list"),
    *router.urls,
]
