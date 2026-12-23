# Rapport technique : Weeb

Weeb est un site vitrine avec un blog et un espace membre. Ce rapport décrit le code tel qu'il
est sur la branche `preprod` à la clôture du dernier lot de [`journal.md`](journal.md) : comment le prendre en
main, comment il est découpé, quelles dépendances il utilise et comment il protège les comptes et
les données.

## 1. Prise en main du code

### Prérequis

| Outil | Version | Usage |
|---|---|---|
| Python | 3.13 | backend |
| Node.js | 22 | frontend |
| Docker et Compose v2 | récent | base PostgreSQL 17, serveur de mail de test, pile complète |
| Git | récent | récupérer le dépôt |

### Configuration

Deux fichiers `.env`, jamais versionnés, se créent à partir de leur modèle :

```bash
cp .env.example .env                    # lu par Django et par Docker Compose
cp frontend/.env.example frontend/.env  # lu par Vite
```

Dans `.env`, il faut renseigner `DJANGO_SECRET_KEY` et `POSTGRES_PASSWORD`. Le README donne une
commande Python qui génère chacun. Tout ce que contient `frontend/.env` part en clair dans le
JavaScript envoyé au navigateur : on n'y met donc aucun secret.

### Lancer le backend et le frontend

```bash
docker compose -f compose.dev.yaml up -d --wait db mailpit   # base et serveur de mail

cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver          # API sur http://localhost:8000
```

Dans un second terminal :

```bash
cd frontend
npm install
npm run dev                         # site sur http://localhost:5173
```

On peut aussi tout lancer en conteneurs avec `docker compose -f compose.dev.yaml up -d --wait`.
L'option `-f` est obligatoire : le dépôt n'a pas de `compose.yaml`, pour qu'une commande ne vise
jamais la mauvaise pile par erreur.

### Créer le superutilisateur

```bash
cd backend
python manage.py createsuperuser    # demande email, prénom, nom, mot de passe
python manage.py peupler_articles   # facultatif : 30 articles de démonstration
```

Le superutilisateur est créé actif. Il ouvre l'administration sur http://localhost:8000/admin/,
où il valide les comptes inscrits.

### Tester l'API

```bash
# Liste publique des articles
curl http://localhost:8000/api/articles/

# Connexion : rend un jeton d'accès et un jeton de rafraîchissement
curl -X POST http://localhost:8000/api/auth/login/ \
  -H 'Content-Type: application/json' \
  -d '{"email": "admin@exemple.fr", "password": "MotDePasse1"}'

# Route protégée : publier un article avec le jeton d'accès
curl -X POST http://localhost:8000/api/articles/ \
  -H 'Authorization: Bearer <jeton d accès>' \
  -H 'Content-Type: application/json' \
  -d '{"title": "Premier article", "content": "Un texte assez long."}'
```

Ouverte dans un navigateur, http://localhost:8000/api/articles/ affiche la même liste dans
l'interface navigable de Django REST Framework.

Les suites de tests automatisés se lancent ainsi :

```bash
# backend, depuis backend/, base démarrée
DJANGO_SETTINGS_MODULE=config.settings.test python manage.py test
# frontend, depuis frontend/
npm run lint && npm test && npm run build
```

## 2. Découpage et fonctionnement de l'application

### Trois parties

| Partie | Technologie | Rôle |
|---|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4 | les pages du site, les formulaires, l'affichage du blog |
| Backend | Django 6, Django REST Framework | une API qui ne rend que du JSON : comptes, articles, contact |
| Base de données | PostgreSQL 17, en conteneur | comptes, articles, messages, jetons émis et révoqués |

Le frontend ne parle jamais à la base : il passe toujours par l'API. Le backend ne produit aucune
page HTML pour le visiteur, seulement l'administration Django pour l'équipe.

### Communication en JSON

Chaque échange est une requête HTTP dont le corps est du JSON. Côté front, un seul fichier fait
les appels réseau : `frontend/src/lib/api.ts`, avec sa fonction `apiFetch`. Elle :

- ajoute l'en-tête `Content-Type: application/json` ;
- ajoute le jeton d'accès (`Authorization: Bearer …`) quand le membre est connecté, sauf sur les
  routes publiques d'authentification ;
- transforme une réponse d'erreur en un objet `{ status, data }` que les formulaires traduisent
  en message lisible (`lib/apiErrors.ts`).

Les listes sont paginées par 12 et ont toujours la même forme :
`{ "count": 30, "next": "…?page=2", "previous": null, "results": [ … ] }`.

En production, le site et l'API sont servis sur le même domaine : le front appelle `/api/`, et
le nginx du serveur envoie ces adresses au conteneur Django.

Le site ne télécharge d'abord que la page d'accueil : chaque autre page, avec ce qu'elle emploie (rendu Markdown, formulaires), est un fichier JavaScript à part, chargé à sa première visite.

### Recherche plein texte

`GET /api/articles/?q=formulaires` rend les articles publiés qui parlent de formulaires, du plus
pertinent au moins pertinent. La recherche est confiée à PostgreSQL, pas codée en Python :

- **PostgreSQL plutôt que SQLite** : PostgreSQL sait découper un texte en mots, les ramener à
  leur racine selon la langue et les indexer. Django l'exploite par
  `django.contrib.postgres.search`, réservé à PostgreSQL. SQLite n'a pas de dictionnaire
  français, et sa recherche passe par une table à part, que Django ne gère pas.
- **Configuration `french`** : « formulaires », « formulaire » et « Formulaire » deviennent tous
  la racine `formulair`, et les mots vides (« le », « des ») sont ignorés. Le titre pèse plus
  que le contenu (poids `A` contre `B`) dans le classement.
- **Syntaxe du visiteur** : la requête est lue comme sur un moteur de recherche (`"mot exact"`,
  `-mot` pour exclure, `or`), et coupée à 200 caractères.
- **Index GIN d'expression** (`article_recherche_idx`) : un index inversé, qui donne pour chaque
  racine la liste des articles qui la contiennent. Il porte sur l'expression même de la recherche
  (titre et contenu en `french`) : aucune colonne n'est ajoutée à la table, et PostgreSQL ne
  l'emploie que si la requête recalcule exactement la même expression, d'où une seule
  définition, dans `articles/models.py`.

**Mesure.** Requête de la liste pour `?q=formulaires`, tri par pertinence compris, hors
pagination (ni `LIMIT 12` ni comptage), relevée par
`EXPLAIN ANALYZE` le 4 décembre 2026 sur la base de développement (PostgreSQL 17.11, AMD Ryzen 7
7735HS, WSL2). « Avec index » interdit la lecture de toute la table, « sans index » interdit les
index. Les 3 000 articles reprennent en boucle les 30 de démonstration, dans une transaction
annulée ensuite ; le mot cherché garde donc la même fréquence, un article sur dix.

| Articles | Avec index | Sans index |
|---|---|---|
| 30 (3 trouvés) | `Bitmap Index Scan on article_recherche_idx` : 1,1 ms | `Seq Scan` : 8 à 10 ms |
| 3 000 (300 trouvés) | `Bitmap Index Scan on article_recherche_idx` : 74 ms | `Seq Scan` : 800 à 900 ms |

Extrait du plan avec index, à 3 000 articles :

```text
EXPLAIN ANALYZE
Sort  (actual time=74.766..74.776 rows=300 loops=1)
  ->  Nested Loop  (actual time=0.843..74.321 rows=300 loops=1)
        ->  Bitmap Heap Scan on articles_article  (actual time=0.577..1.254 rows=300 loops=1)
              ->  Bitmap Index Scan on article_recherche_idx  (actual time=0.546..0.547 rows=300 loops=1)
Execution Time: 74.901 ms
```

Sans index, PostgreSQL découpe en mots les 3 000 articles pour en garder 300 : dix fois plus
lent. Avec l'index, trouver les 300 articles prend un peu plus d'une milliseconde ; le reste
du temps est le calcul de la pertinence, qui refait le découpage de chaque article trouvé.
C'est le coût d'un index sans colonne ajoutée, et la raison pour laquelle la requête du
visiteur est bornée.

**Limite** : la recherche distingue les accents. « securite » ne trouve pas « sécurité ».

### Flux d'authentification JWT

Un JWT (JSON Web Token) est un jeton signé par le serveur, que le navigateur renvoie à chaque
requête pour prouver qui il est. Le projet en utilise deux :

| Jeton | Durée | Rôle |
|---|---|---|
| accès (`access`) | 15 minutes | accompagne chaque requête protégée |
| rafraîchissement (`refresh`) | 1 jour | sert seulement à obtenir un nouveau jeton d'accès |

Le déroulé :

1. Le membre envoie son email et son mot de passe à `POST /api/auth/login/`. L'API rend les deux
   jetons, que le front range dans le stockage local du navigateur (`lib/tokens.ts`).
2. Chaque requête protégée porte le jeton d'accès.
3. Quand l'API répond `401` (jeton expiré), `apiFetch` appelle seul
   `POST /api/auth/login/refresh/`, range la nouvelle paire, puis rejoue la requête une fois.
   Si plusieurs requêtes reçoivent un `401` en même temps, un seul renouvellement est lancé.
4. Chaque renouvellement rend un nouveau jeton de rafraîchissement et met l'ancien sur liste
   noire : un jeton volé puis réutilisé est refusé.
5. La déconnexion (`POST /api/auth/logout/`) met le jeton de rafraîchissement sur liste noire,
   et le front efface les deux jetons.

## 3. Structure du projet Django

```
backend/
├── config/        le projet : réglages, routeur principal, sonde de santé
├── accounts/      les comptes et l'authentification
├── articles/      le blog
├── comments/      les commentaires des articles
├── contact/       le formulaire de contact
├── locale/        les messages de simplejwt traduits en français
└── manage.py      lance le serveur, les migrations, les tests
```

### Le projet `config`

| Fichier | Rôle |
|---|---|
| `settings/base.py` | réglages communs : applications, API, JWT, quotas, CORS |
| `settings/development.py` | mode debug, emails vers Mailpit |
| `settings/test.py` | clé factice, emails gardés en mémoire, quotas éteints |
| `settings/production.py` | debug coupé, HTTPS imposé, aucune valeur par défaut pour les secrets |
| `urls.py` | répartit les adresses : `/api/auth/` vers `accounts`, `/api/` vers `articles`, `comments` et `contact`, `/admin/`, et `/sitemap-articles.xml` (le plan du site des articles) |
| `views.py` | `/health/`, la sonde qui vérifie que la base répond, utilisée par Docker |
| `rapport_erreurs.py` | le rapport envoyé par email lors d'une erreur 500, sans donnée personnelle |
| `environnement.py` | lit l'environnement par de petites fonctions (`env_required`, `env_bool`, …) et refuse de démarrer sur une valeur illisible |
| `admin_sous_verrou.py` | l'enregistrement de l'admin : la ligne est relue sous verrou, seuls les champs changés s'écrivent |

### Les applications

Chaque application regroupe un domaine et suit le même découpage :

| Fichier | Rôle |
|---|---|
| `models.py` | les tables de la base |
| `serializers.py` | valident le JSON reçu et fabriquent le JSON rendu |
| `views.py` | reçoivent la requête, vérifient les droits, appellent le serializer |
| `urls.py` | les adresses de l'application |
| `admin.py` | l'écran d'administration |
| `tests.py` (un paquet `tests/` au-delà de 400 lignes) | les tests automatisés |

**`accounts`** : `CustomUser` remplace l'utilisateur de Django : on se connecte par email, sans
nom d'utilisateur. `public_name` rend « Prénom Nom » (ou « Auteur anonyme »), seul nom montré aux visiteurs.
`validators.py` impose la complexité du mot de passe. `emails.py` rédige et envoie le lien de
réinitialisation et l'avis de tentative d'inscription, une fois au plus par fenêtre (un
changement de mot de passe rouvre l'envoi du lien). Les vues couvrent l'inscription, la connexion,
le renouvellement des jetons, la réinitialisation et le changement du mot de passe, la suppression
du compte.

**`articles`** : `Article` porte un titre, un texte, une image facultative, un auteur, un statut
(brouillon ou publié) et trois dates. `ArticleViewSet` fournit les cinq opérations (lister, lire,
créer, modifier, supprimer) et une sixième, lister ses propres articles.
La liste rend un extrait du texte, calculé par la base, au lieu du texte entier.
`permissions.py` contient `IsOwnerOrReadOnly` : tout le monde lit, seul l'auteur modifie ou
supprime. `signals.py` efface du disque l'image d'un article remplacée ou supprimée. La commande
`peupler_articles` publie ou réécrit 30 articles de démonstration en sections Markdown ; `--production` l'ouvre à la base de production. Le modèle `Article` a évolué par migration sur une base remplie : le statut et la date de publication ont été ajoutés, les articles existants marqués publiés à leur date de création. `Category` (nom, slug) classe les articles par une relation plusieurs-à-plusieurs, gérée dans l'admin ; la liste charge les catégories de toute une page en une requête (`prefetch_related`), au lieu d'une par article.

**`comments`** : `Comment` rattache un texte de 2 à 2 000 caractères à un article et à son auteur, avec un drapeau `is_hidden`. `ArticleCommentsView` rend à tout visiteur les commentaires visibles d'un article et en crée un pour le membre connecté ; le brouillon d'un autre y répond 404, par la même règle que le détail d'article. `CommentModerationView` masque ou démasque un commentaire ; `permissions.py` contient `PeutModerer` : seuls l'auteur de l'article commenté et l'équipe le peuvent ; tout autre membre reçoit 403, ou 404 sous un brouillon. L'admin masque ou supprime un commentaire, sans le réécrire ni en créer.

**`contact`** : `Contact` enregistre prénom, nom, email, sujet et message. `ContactCreateView`
reçoit le formulaire sans connexion. La commande `purger_contacts` supprime les messages de plus
de 90 jours. L'admin les lit et les supprime, sans les modifier ni en créer.

## 4. Choix des dépendances

### Backend (`backend/requirements.txt`)

| Dépendance | Version | Pourquoi |
|---|---|---|
| Django | 6.0.8 | cadre complet et éprouvé : base de données, migrations, administration, sécurité (hachage des mots de passe, protections HTTP) |
| djangorestframework | 3.18.2 | transforme Django en API JSON : serializers, permissions, pagination, limitation de débit |
| djangorestframework_simplejwt | 5.5.1 | jetons JWT avec rotation et liste noire, intégrés à DRF |
| django-cors-headers | 4.9.0 | autorise, en développement, le front (port 5173) à appeler l'API (port 8000) |
| psycopg / psycopg-binary | 3.3.5 | pilote PostgreSQL recommandé par Django |
| pillow | 13.0.0 | lit et réencode les images d'article : vérifie leur contenu, retire leurs métadonnées |
| python-dotenv | 1.2.3 | lit le fichier `.env` en développement |
| gunicorn | 26.2.0 | serveur d'application de production, à la place du `runserver` de développement |
| markdown-it-py | 4.4.0 | tire le texte brut d'un article pour l'extrait des listes (CommonMark, comme le détail, coût linéaire) |

Les autres lignes du fichier (`asgiref`, `sqlparse`, `PyJWT`, `typing_extensions`, `mdurl`) sont des
dépendances de celles-ci, figées pour que chaque installation soit identique.

### Frontend (`frontend/package.json`)

| Dépendance | Version | Pourquoi |
|---|---|---|
| react, react-dom | 19.2 | bibliothèque d'interface la plus répandue, demandée par le projet |
| react-router-dom | 7.18 | navigation entre les pages sans recharger le site |
| tailwindcss, @tailwindcss/vite | 4.1 | mise en forme par classes utilitaires, thème clair et sombre par variables |
| lucide-react | 0.562 | icônes légères, importées une par une |
| embla-carousel-react, -autoplay | 8.6 | carrousel de la page d'accueil, accessible et léger |
| react-markdown | 10.1 | affiche le texte des articles écrit en Markdown, sans jamais interpréter de HTML brut |
| react-error-boundary | 6.1 | affiche une page d'erreur dans le gabarit, au lieu d'un écran blanc, quand une page plante à l'affichage |
| @tailwindcss/typography | 0.5 | met en forme un texte long (titres, listes, citations), branché sur les couleurs du thème |
| react-hook-form, zod, @hookform/resolvers | 7.94, 4.6, 7.0 | formulaires : les champs sont suivis par une bibliothèque reconnue, les règles de saisie sont écrites en schémas Zod |
| @tanstack/react-query | 5.108 | charge et garde en cache les données de l'API ; une écriture invalide les listes au lieu de les recharger à la main |
| typescript | 5.9 | typage : une erreur de forme de données se voit à la compilation |
| vite, @vitejs/plugin-react | 7.3, 5.1 | serveur de développement rapide et construction du site |
| vitest, jsdom, @testing-library/react | 5.0, 30.0, 16.3 | tests des composants dans un faux navigateur |
| @playwright/test | 1.63 | parcours de bout en bout dans un vrai Chromium |
| eslint, typescript-eslint | 10.14, 8.72 | contrôle de style et d'erreurs courantes |

Le bloc `overrides` de `package.json` impose une version corrigée à des dépendances indirectes : `postcss-selector-parser` (6.1.5 au moins) y remplace la version qu'épingle @tailwindcss/typography, touchée par une faille modérée que l'audit de la CI refuserait. `minimatch` (11.0.1 au moins), dont se sert ESLint, y est imposé pour la même raison.

### Infrastructure

| Élément | Version | Pourquoi |
|---|---|---|
| PostgreSQL | 17 (image `postgres:17-alpine`) | base relationnelle robuste, la même en développement et en production |
| Mailpit | 1.31 | reçoit les emails du développement et les affiche sans les envoyer |
| nginx | 1.30 | sert le site construit, les images et les fichiers statiques en production |
| GitHub Actions | - | lance les tests et contrôle les images sur `preprod`, `main` et leurs PR ; sur `main`, publie les images sur GHCR puis déploie sur le serveur en SSH (`docs/deploiement.md`) |

## 5. Authentification et sécurisation

### Procédure d'authentification

| Étape | Route | Ce qui se passe |
|---|---|---|
| Inscription | `POST /api/auth/register/` | prénom, nom, email, mot de passe. Le compte est créé **inactif**. Une adresse déjà inscrite reçoit la même réponse, et son titulaire un email |
| Validation | administration Django | un administrateur coche « actif » dans la liste des comptes. Avant cela, aucun jeton n'est délivré |
| Connexion | `POST /api/auth/login/` | email et mot de passe ; rend les deux jetons. L'email est enregistré et cherché en minuscules |
| Renouvellement | `POST /api/auth/login/refresh/` | rend une paire neuve, l'ancien refresh passe sur liste noire. Un compte supprimé ou désactivé reçoit `401` |
| Déconnexion | `POST /api/auth/logout/` | le refresh passe sur liste noire |
| Mot de passe oublié | `POST /api/auth/password-reset/` | envoie par email un lien vers `/reset-password` du site, avec un identifiant et un jeton à usage unique, lien valable une heure. Répond toujours `200`, que le compte existe ou non |
| Nouveau mot de passe | `POST /api/auth/password-reset/confirm/` | vérifie le jeton, change le mot de passe et révoque toutes les sessions du compte |
| Changement | `POST /api/auth/password-change/` | membre connecté, ancien mot de passe redonné ; ferme les autres sessions et rend une paire neuve |
| Suppression | `DELETE /api/auth/account/` | membre connecté, mot de passe redonné ; supprime le compte, ses articles et ses commentaires |

Le mot de passe doit faire 8 à 128 caractères, ne pas être courant ni entièrement numérique, ne
pas ressembler aux nom et email du compte, et contenir une majuscule, une minuscule et un
chiffre. Il est stocké haché par Django, jamais en clair.

### Gestion des permissions

Le visiteur n'a pas de jeton ; le membre est connecté avec un compte validé ; l'auteur a écrit
l'article visé. Un test (`backend/config/tests/test_acces.py`) rejoue chaque profil sur chaque route.

| Méthode | Route | Accès | Rôle |
|---|---|---|---|
| `POST` | `/api/auth/register/` | public | Inscription. Le compte est créé **inactif** |
| `POST` | `/api/auth/login/` | public | Rend un jeton d'accès et un jeton de rafraîchissement |
| `POST` | `/api/auth/login/refresh/` | public | Renouvelle le jeton d'accès et rend un refresh neuf |
| `POST` | `/api/auth/logout/` | public | Révoque le jeton de rafraîchissement envoyé |
| `POST` | `/api/auth/password-reset/` | public | Envoie le lien par email. Répond toujours `200` |
| `POST` | `/api/auth/password-reset/confirm/` | public | `uid`, `token`, nouveau mot de passe. Révoque tous les jetons |
| `POST` | `/api/auth/password-change/` | connecté | Révoque les autres sessions, rend une paire neuve |
| `DELETE` | `/api/auth/account/` | connecté | Mot de passe redonné. Supprime le compte, ses articles et ses commentaires |
| `GET` | `/api/articles/` | public | Liste paginée par 12 des articles **publiés** : `{count, next, previous, results}`. `?q=` : recherche plein texte en français, classée par pertinence ; `?category=<slug>` filtre par catégorie |
| `GET` | `/api/articles/{id}/` | public | Détail ; `cover` vaut une URL ou `null`. Un brouillon répond `404` à tout autre que son auteur. |
| `GET` | `/api/articles/mine/` | connecté | Les articles du compte connecté, brouillons compris, paginés, avec leur `status`. `?q=` comme la liste |
| `POST` | `/api/articles/` | connecté | `content` : de 10 à 20 000 caractères. `cover` facultative, en multipart : JPEG, PNG ou WebP lu dans le contenu, 5 Mo et 40 mégapixels au plus ; `category_slugs` : liste de slugs, facultative, au plus autant que de catégories existantes |
| `PUT` `PATCH` `DELETE` | `/api/articles/{id}/` | auteur | `cover` vide, ou `null` en JSON, retire l'image ; `category_slugs` remplace les catégories, une liste vide les retire toutes, absent, un `PATCH` les garde |
| `GET` | `/api/articles/{id}/comments/` | public | Commentaires non masqués, du plus ancien au plus récent, paginés par 12 |
| `POST` | `/api/articles/{id}/comments/` | connecté | `content` : de 2 à 2 000 caractères. Auteur et article fixés par le serveur |
| `PATCH` | `/api/comments/{id}/` | auteur | `is_hidden` seul. Auteur de l'article commenté, ou membre de l'équipe ; tout autre membre reçoit `403`, ou `404` sous un brouillon |
| `GET` | `/api/categories/` | public | Toutes les catégories, `[{name, slug}]`, sans pagination |
| `POST` | `/api/contact/` | public | `message` : de 10 à 5 000 caractères |
| `GET` | `/api/` | connecté | Index du routeur DRF : navigable en développement, JSON seul en production |
| `GET` | `/sitemap-articles.xml` | public | Plan du site des articles publiés (XML), adresses sur `FRONTEND_URL` |

L'auteur d'un article est toujours le compte connecté, fixé par le serveur : le client ne peut
pas publier au nom d'un autre.

Un article porte un statut, `draft` (brouillon) ou `published` (publié, par défaut). Un brouillon n'existe que pour son auteur : absent de la liste publique, il répond `404` à tout autre membre, même sur sa modification ; le visiteur reçoit `401` avant toute recherche. La date de publication (`published_at`) est posée par le serveur à la première publication.

### Sécurité des routes

**Fermé par défaut.** Le réglage global de DRF exige un jeton (`IsAuthenticated`). Chaque route
publique le dit explicitement dans sa vue (`AllowAny`, ou lecture libre pour les articles et leurs commentaires). Une
route oubliée est donc fermée, jamais ouverte par accident.

**Limitation de débit.** Les routes sensibles ont un quota ; au-delà, l'API répond `429`. Par
exemple 5 connexions par minute et par adresse IP, 3 demandes de réinitialisation par heure,
20 écritures d'article et 10 commentaires par heure et par compte. Les quotas se règlent dans le `.env`. En
production, les compteurs vivent dans une table de la base, partagée par les trois processus
Gunicorn : gardés en mémoire, chacun aurait les siens et le plafond réel serait triplé. La
connexion à l'administration, hors de l'API, est limitée par le nginx du serveur : cinq essais
d'affilée par adresse IP, puis un toutes les douze secondes.

**Images envoyées.** Chaque image est jugée sur son contenu et non sur son nom, limitée en poids
et en taille, puis réenregistrée en WebP sous un nom tiré au hasard, sans ses métadonnées
(lieu, date, appareil).

**CORS.** Le CORS est la règle du navigateur qui décide quel site a le droit d'appeler l'API.
En développement, seule l'adresse de Vite est autorisée. En production, la liste est vide : le
site et l'API partagent le même domaine et n'en ont pas besoin.

**HTTPS et en-têtes.** En production, Django redirige tout vers HTTPS, marque ses cookies
`Secure` et interdit l'affichage du site dans une iframe. Le nginx du front pose une politique
de sécurité du contenu (CSP) qui bloque les scripts venus d'ailleurs. Les conteneurs ne
publient leurs ports que sur `127.0.0.1` : seul le nginx du serveur, qui gère le certificat,
est joignable depuis Internet.

**Secrets.** Clé secrète, mot de passe de la base et identifiants SMTP vivent dans des `.env`
jamais versionnés, chacun avec un modèle `.example` sans valeur réelle. La production n'a aucune
valeur de repli : une variable manquante empêche le démarrage au lieu de laisser passer une
valeur de test. Le rapport d'erreur 500 envoyé aux administrateurs masque le corps des
requêtes, les adresses IP et l'email du compte.

### RGPD

| Donnée | Quand | Finalité | Durée de conservation |
|---|---|---|---|
| prénom, nom, email, mot de passe haché | inscription | identifier le compte ; prénom et nom signent les articles et les commentaires publiés | tant que le compte existe |
| titre, texte, image d'un article | enregistrement, brouillon compris | afficher le blog | tant que l'article et le compte existent |
| texte d'un commentaire | envoi d'un commentaire | afficher la discussion sous l'article ; prénom et nom du compte le signent | tant que le commentaire, l'article et le compte existent ; masqué, il reste en base sans être montré |
| prénom, nom, email, sujet, message | formulaire de contact | répondre au message | 90 jours, puis suppression automatique (`purger_contacts`, lancé chaque jour en production) |
| adresse IP | connexion, inscription, réinitialisation du mot de passe, message de contact | limiter les essais répétés | deux jours au plus (`purger_quotas`, lancé chaque jour en production) ; les journaux techniques du serveur la notent aussi à chaque visite, avec la page demandée, l'heure et le navigateur utilisé |
| jetons de connexion et écart d'horloge avec le serveur | connexion | garder la session ouverte | dans le navigateur, effacés à la déconnexion (une session qui expire sans déconnexion peut les y laisser jusqu'à la connexion suivante) ; le serveur garde la liste des jetons de rafraîchissement émis et révoqués, rattachés au compte, purgée chaque jour une fois expirés |
| préférence de thème | à chaque changement de thème, pour tout visiteur | afficher le thème clair ou sombre | stockée dans le navigateur seulement |

L'email n'est jamais affiché aux visiteurs : les articles et les commentaires sont signés « Prénom Nom ». Le site ne
pose aucun cookie publicitaire et ne mesure pas l'audience. Les données ne sont cédées à aucun
tiers ; seul le relais d'envoi d'emails reçoit l'adresse et le message de réinitialisation ou
d'avis d'inscription.

**Droits des utilisateurs.** Le membre supprime lui-même son compte, ses articles et ses commentaires depuis la page
« Supprimer mon compte ». L'accès, la rectification et toute autre demande passent par le
formulaire de contact. La page « Politique de confidentialité » du site (`/privacy`) expose ces
informations au visiteur.

### Limites actuelles

Ces points sont connus.

**Sécurité**

- **Les jetons sont lisibles par les scripts de la page.** Ils sont rangés dans le stockage local
  du navigateur. La CSP bloque les scripts injectés, mais une faille qui la contournerait
  emporterait le jeton de rafraîchissement, valable un jour. Piste : un cookie `httpOnly`.
- **L'envoi d'un email se mesure encore au temps de réponse.** L'inscription d'une adresse déjà
  prise hache le mot de passe reçu comme une neuve. L'avis d'inscription part au plus une fois
  par compte et par heure, le lien de réinitialisation une fois par quart d'heure ; mais l'un et
  l'autre partent pendant la requête. L'égaliser demanderait une file de tâches.
- **Le mot de passe de réinitialisation n'est pas comparé à l'email du compte**, alors qu'il l'est
  à l'inscription.
- **`/admin/` n'a pas de restriction d'adresse** : seuls les essais de connexion y sont limités,
  au nginx du serveur. **HSTS est réglé à une heure**. Prévu : filtre d'adresse, HSTS à un jour
  (`docs/deploiement.md`, § « Mesures prévues »).

**RGPD et exploitation**

- **Seul l'hébergeur sauvegarde le serveur.** C'est jugé suffisant à l'échelle de ce projet ; une
  sauvegarde nocturne de la base et des images reste une piste (`docs/deploiement.md`, § « Mesures
  prévues »).
- **Les inscriptions jamais validées sont gardées sans limite**, aucune purge ne les supprime.
- **Pas d'export des données ni de modification du profil** : l'accès et la rectification passent
  par un message à l'équipe, traité à la main.
- **L'équipe voit tout depuis l'administration**, emails compris.
- **Le job e2e reconstruit ses images sans cache de couches** : Compose ne lit pas le cache `gha`
  sans `bake` ; seuls npm et Chromium sont mis en cache.
- **Aucun index ne sert l'ordre de la liste d'articles** (`created_at`, `id`) : sans enjeu au
  volume d'une démonstration, à poser avant un gros volume.
- **La recherche distingue les accents** : « securite » ne trouve pas « sécurité » (§ 2,
  « Recherche plein texte »).
