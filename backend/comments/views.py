from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils.functional import cached_property
from rest_framework import generics
from rest_framework.permissions import IsAuthenticated, IsAuthenticatedOrReadOnly

from accounts.serializers import membre_sous_verrou
from articles.models import Article

from .models import Comment
from .permissions import PeutModerer
from .serializers import CommentModerationSerializer, CommentSerializer


class ArticleCommentsView(generics.ListCreateAPIView):
    """Les commentaires d'un article : lecture PUBLIQUE, écriture réservée au membre connecté."""

    serializer_class = CommentSerializer
    permission_classes = [IsAuthenticatedOrReadOnly]
    throttle_scope = "comment_write"

    def get_throttles(self):
        # Quota sur la seule création : la lecture reste libre.
        if self.request.method == "POST":
            return super().get_throttles()
        return []

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        # Avant la validation du corps : un brouillon d'un autre répond 404, jamais 400.
        self.article

    @cached_property
    def article(self):
        # La règle des brouillons est celle des articles : celui d'un autre répond 404, commentaires compris.
        return get_object_or_404(
            Article.objects.visibles_par(self.request.user).only("pk"), pk=self.kwargs["article_pk"]
        )

    def get_queryset(self):
        return Comment.objects.filter(article=self.article, is_hidden=False).select_related("author")

    def perform_create(self, serializer):
        # Relus sous verrou : supprimé depuis initial(), l'un ou l'autre ferait lever sa clé étrangère en 500.
        with transaction.atomic():
            membre = membre_sous_verrou(self.request.user)
            article = get_object_or_404(
                Article.objects.visibles_par(membre).only("pk").select_for_update(), pk=self.article.pk
            )
            # Auteur et article viennent du serveur, JAMAIS du corps envoyé.
            serializer.save(author=membre, article=article)


class CommentModerationView(generics.UpdateAPIView):
    """Masquer ou démasquer un commentaire : PATCH seul, réservé à l'auteur de l'article et au personnel."""

    serializer_class = CommentModerationSerializer
    permission_classes = [IsAuthenticated, PeutModerer]
    http_method_names = ["patch"]

    def get_queryset(self):
        # Masqués compris : on peut démasquer. Sous le brouillon d'un autre, 404 comme la liste.
        commentaires = Comment.objects.select_related("article").defer(
            "article__content", "article__texte"
        )
        if self.request.user.is_staff:
            return commentaires
        return commentaires.filter(article__in=Article.objects.visibles_par(self.request.user))

    def perform_update(self, serializer):
        # L'instance de get_object() a pu vieillir : l'enregistrer réinsérerait un commentaire disparu
        # et annulerait un masquage fait depuis. Compte et commentaire relus sous verrou, le droit rejoué.
        with transaction.atomic():
            self.request.user = membre_sous_verrou(self.request.user)
            serializer.instance = get_object_or_404(
                self.get_queryset().select_for_update(of=("self",)), pk=serializer.instance.pk
            )
            self.check_object_permissions(self.request, serializer.instance)
            # Déjà dans l'état demandé : save() avancerait la date du masquage, que l'admin affiche.
            actuel = serializer.instance.is_hidden
            if serializer.validated_data.get("is_hidden", actuel) != actuel:
                serializer.save()
