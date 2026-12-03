# Propositions d'amélioration — 3 décembre 2026

Source du prochain plan de chapitres. Deux familles : la finition web, rapide et visible
(lot A), et les fonctionnalités qui donnent du corps au blog (lots B à F).

Constaté le 2026-12-03 sur la production (`curl` et Lighthouse mobile, page d'accueil) :
accessibilité 100, bonnes pratiques 100, référencement 83 ; `robots.txt` et toute adresse
inconnue servent `index.html` en `200` ; un seul `<title>Weeb</title>` pour tout le site ;
aucune `meta description` ; un seul parcours Playwright (connexion) ; un seul paquet JS
d'environ 450 Ko.

## Lot A — Finition web (petits tickets, à faire d'abord)

1. **Titre d'onglet par page** : un `<title>` posé par chaque page (natif en React 19), dont
   le titre de l'article sur `/articles/:id`. Critère WCAG 2.4.2.
2. **`robots.txt` et `sitemap.xml`** servis depuis `frontend/public/` ; `nginx.conf` ne
   renvoie plus `index.html` pour un fichier absent qui porte une extension.
3. **`meta description` et Open Graph** (`og:title`, `og:description`, `og:image`) dans
   `index.html`.
4. **Logo de l'en-tête** : nom accessible qui contient le texte visible « weeb »
   (Lighthouse `label-content-name-mismatch`).
5. **Garde-fou d'affichage** : une page « Une erreur est survenue » plutôt qu'un écran blanc
   (`errorElement` du routeur ou composant de type error boundary).
6. **Chargement des pages à la demande** (`React.lazy` + `Suspense`) : le rendu Markdown et
   les formulaires sortent du paquet initial.

## Lot B — Espace auteur : « Mes articles » et brouillons

- `GET /api/articles/?author=me` (ou `/api/articles/mine/`) et une page « Mes articles »
  dans le menu d'un membre connecté.
- Champ `status` (`draft` / `published`) et `published_at` : un brouillon n'est visible que
  par son auteur ; la liste publique ne rend que les articles publiés.
- Intérêt pour le jury : un modèle qui évolue (migration sur base remplie), un filtrage par
  droits côté serveur, un écran propre au membre.

## Lot C — Recherche plein texte en français

- `GET /api/articles/?q=…` par la recherche plein texte de PostgreSQL
  (`SearchVector` / `SearchQuery` en configuration `french`, classement par `SearchRank`),
  index GIN sur le vecteur.
- Champ de recherche sur `/blog`, synchronisé avec l'URL (`?q=`), pagination conservée.
- Intérêt pour le jury : justifie PostgreSQL plutôt que SQLite, montre un index et une
  mesure de performance.

## Lot D — Catégories

- Nouveau modèle `Category` (nom, slug), relation plusieurs-à-plusieurs avec `Article`,
  gérée dans l'admin.
- Filtre `?category=<slug>` côté API, puces cliquables sur les cartes et sur `/blog`,
  choix dans le formulaire d'article ; les 30 articles de démonstration reçoivent la leur.
- Intérêt pour le jury : modélisation relationnelle, requêtes sans N+1
  (`prefetch_related`), test de coût des listes.

## Lot E — Commentaires modérés

- Nouvelle app `comments` (une app par domaine) : un membre connecté commente un article ;
  l'auteur de l'article et l'admin peuvent masquer un commentaire.
- Liste paginée sous l'article, quota d'écriture (`throttle_scope`), rendu en texte simple.
- Intérêt pour le jury : seconde ressource avec permissions croisées (auteur du commentaire,
  auteur de l'article, admin), modération.

## Lot F — Confirmation de l'adresse email à l'inscription (au choix)

- Remplacer ou compléter l'activation par un administrateur par un lien de confirmation
  envoyé par email, sur le modèle de la réinitialisation (jeton signé, `FRONTEND_URL`).
- À trancher : l'activation manuelle est un choix défendable contre le spam ; la
  confirmation par email est l'usage courant.

## Lot G — Parcours de bout en bout

À placer après les lots qu'ils couvrent :
- inscription puis activation, puis connexion ;
- publication, modification et suppression d'un article (brouillon puis publication si le
  lot B est fait) ;
- recherche et filtre par catégorie (si les lots C et D sont faits).

## Ordre conseillé

A → B → C → D → G, puis E et F selon le temps disponible. A est indépendant ; B change le
modèle `Article` et passe avant C et D, qui touchent la même liste ; G vient en dernier.
