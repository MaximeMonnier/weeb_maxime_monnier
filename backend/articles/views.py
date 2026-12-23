from django.contrib.postgres.search import SearchQuery, SearchRank
from django.db import transaction
from django.db.models import Value
from django.db.models.functions import Coalesce, Left, Length, NullIf
from django.db.models.lookups import GreaterThan
from django.shortcuts import get_object_or_404
from rest_framework import generics, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAuthenticatedOrReadOnly

from accounts.serializers import membre_sous_verrou

from .models import CONFIG_DE_RECHERCHE, VECTEUR_DE_RECHERCHE, Article, Category
from .serializers import ArticleListSerializer, ArticleSerializer, CategorySerializer
from .permissions import IsOwnerOrReadOnly

LONGUEUR_EXTRAIT = 100
LONGUEUR_RECHERCHE_MAX = 200

# Les actions qui rendent des extraits et acceptent ?q= : un seul endroit pour le serializer et la requête.
ACTIONS_DE_LISTE = ("list", "mine")


def verrouiller_les_categories(serializer):
    """Verrouille les catégories choisies ; 400 si l'une a été supprimée depuis la validation."""
    choisies = {categorie.pk for categorie in serializer.validated_data.get("categories", ())}
    if not choisies:
        return
    # Par id croissant : deux articles aux mêmes catégories ne s'attendent pas l'un l'autre.
    presentes = Category.objects.select_for_update(no_key=True).filter(pk__in=choisies).order_by("pk")
    if len(presentes) != len(choisies):
        raise ValidationError({"category_slugs": ["Une catégorie choisie n'existe plus."]})


class ArticleViewSet(viewsets.ModelViewSet):
    """CRUD des articles : lecture PUBLIQUE des articles publiés, écriture réservée à l'auteur."""
    # Sans jointure, la liste chercherait le public_name de l'auteur une fois par article ;
    # sans prefetch, ses catégories, une requête par article.
    queryset = Article.objects.select_related("author").prefetch_related("categories")
    serializer_class = ArticleSerializer
    permission_classes = [IsAuthenticatedOrReadOnly, IsOwnerOrReadOnly]
    throttle_scope = "article_write"

    def get_throttles(self):
        # Quota sur les écritures qui peuvent déposer une image ; lecture et suppression restent libres.
        if self.action in ("create", "update", "partial_update"):
            return super().get_throttles()
        return []

    def get_serializer_class(self):
        # Les listes seules : le détail et l'écriture ont besoin du champ content.
        if self.action in ACTIONS_DE_LISTE:
            return ArticleListSerializer
        return super().get_serializer_class()

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if self.action == "list":
            queryset = self.filtrer_par_categorie(queryset.publies())
        elif self.action == "mine":
            queryset = queryset.filter(author=user)
        else:
            # Un brouillon d'un autre répond 404 : sa seule existence ne se révèle pas.
            queryset = queryset.visibles_par(user)
        if self.action in ACTIONS_DE_LISTE:
            queryset = self.filtrer_par_recherche(queryset)
            # Sans l'annotate, content et texte seraient rechargés ligne par ligne ; sans le defer, ils voyageraient entiers.
            # La coupure se mesure ici : au front, il faudrait recopier LONGUEUR_EXTRAIT.
            # Texte vide (écrit sans save(), ou sans mot) : le Markdown brut du contenu sert d'extrait.
            source = Coalesce(NullIf("texte", Value("")), "content")
            return queryset.defer("content", "texte").annotate(
                excerpt=Left(source, LONGUEUR_EXTRAIT),
                excerpt_truncated=GreaterThan(Length(source), LONGUEUR_EXTRAIT),
            )
        return queryset

    def parametre(self, nom):
        """Le paramètre d'URL `nom`, nettoyé ; vide s'il manque."""
        # Un NUL fait lever psycopg : une 500 par requête anonyme, et un courriel aux admins.
        return self.request.query_params.get(nom, "").replace("\x00", "").strip()

    def filtrer_par_categorie(self, queryset):
        """Les articles de la catégorie ?category=<slug> ; un slug inconnu n'en trouve aucun, sans ?category= tous."""
        slug = self.parametre("category")
        # Un seul slug par requête : la jointure ne double donc aucune ligne.
        return queryset.filter(categories__slug=slug) if slug else queryset

    def filtrer_par_recherche(self, queryset):
        """Les articles qui répondent à ?q=, du plus pertinent au moins pertinent ; sans q, tous."""
        recherche = self.parametre("q")
        # Le rang refait le vecteur de chaque article trouvé : un q sans borne coûterait sans fin.
        recherche = recherche[:LONGUEUR_RECHERCHE_MAX]
        if not recherche:
            return queryset
        requete = SearchQuery(recherche, config=CONFIG_DE_RECHERCHE, search_type="websearch")
        # alias, pas annotate : le tsvector de chaque article ne doit pas voyager dans le SELECT.
        # Le rang départage la pertinence, l'ordre du modèle le reste : sans lui la pagination double un article.
        return queryset.alias(
            document=VECTEUR_DE_RECHERCHE,
            rang=SearchRank(VECTEUR_DE_RECHERCHE, requete),
        ).filter(document=requete).order_by("-rang", *Article._meta.ordering)

    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def mine(self, request):
        """Tous les articles de l'auteur connecté, brouillons compris, paginés."""
        page = self.paginate_queryset(self.get_queryset())
        return self.get_paginated_response(self.get_serializer(page, many=True).data)

    def perform_create(self, serializer):
        # Compte relu sous verrou : supprimé depuis l'authentification, il ferait lever la clé étrangère en 500.
        with transaction.atomic():
            membre = membre_sous_verrou(self.request.user)
            verrouiller_les_categories(serializer)
            # L'auteur = l'utilisateur connecté. JAMAIS fourni par le client.
            serializer.save(author=membre)

    def perform_update(self, serializer):
        # L'instance de get_object() a pu vieillir : l'enregistrer réinsérerait un article disparu
        # et défairait une modification faite depuis. On écrit celle relue sous verrou.
        with transaction.atomic():
            membre_sous_verrou(self.request.user)
            serializer.instance = get_object_or_404(
                Article.objects.select_for_update(), pk=serializer.instance.pk
            )
            self.check_object_permissions(self.request, serializer.instance)
            verrouiller_les_categories(serializer)
            serializer.save()

    def perform_destroy(self, instance):
        # Compte et article relus sous verrou, le droit rejoué : l'un ou l'autre a pu changer depuis get_object().
        with transaction.atomic():
            membre_sous_verrou(self.request.user)
            article = get_object_or_404(Article.objects.select_for_update(), pk=instance.pk)
            self.check_object_permissions(self.request, article)
            article.delete()


class CategoryListView(generics.ListAPIView):
    """Les catégories : lecture PUBLIQUE, non paginée (liste courte, lue entière par le blog et le formulaire)."""
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [AllowAny]
    pagination_class = None
