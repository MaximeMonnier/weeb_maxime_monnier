# Weeb

Blog avec espace membre : API REST en Django et interface en React.

| Dossier | Rôle | Port en développement |
|---|---|---|
| `backend/` | API REST : Django 6 + Django REST Framework, JWT | `8000` |
| `frontend/` | Interface : React 19 + TypeScript + Vite + Tailwind CSS 4 | `5173` |

Le rapport technique (architecture, dépendances, sécurité, RGPD) est dans
[`docs/rapport-technique.md`](docs/rapport-technique.md).

- [Prérequis](#prérequis)
- [Installation](#installation)
- [Lancer le projet](#lancer-le-projet)
- [Tester](#tester)
- [Commandes utiles](#commandes-utiles)
- [Déployer](#déployer)
- [Configuration par environnement](#configuration-par-environnement)
- [L'API](#lapi)
- [Structure](#structure)
- [Contribuer](#contribuer)
- [Résolution de problèmes](#résolution-de-problèmes)

## Prérequis

Python 3.13, Node.js 22, Docker avec Compose v2, Git.

## Installation

```bash
cp .env.example .env                    # Django et Docker Compose
cp frontend/.env.example frontend/.env  # Vite : tout y part en clair dans le JavaScript servi

# DJANGO_SECRET_KEY, puis POSTGRES_PASSWORD, à coller dans .env (alphabets sans `$` ni `#`, que Compose interpréterait)
python3 -c 'import secrets, string; print("".join(secrets.choice(string.ascii_letters + string.digits + "!@%^&*(-_=+)") for _ in range(50)))'
python3 -c 'import secrets, string; a = string.ascii_letters + string.digits; print("".join(secrets.choice(a) for _ in range(32)))'

docker compose -f compose.dev.yaml up -d --wait db

cd backend
python3 -m venv venv && source venv/bin/activate   # Windows : venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
cd ../frontend && npm install
```

- Le `-f` est obligatoire pour **toutes** les commandes Compose : il n'y a pas de `compose.yaml`.
  `export COMPOSE_FILE=compose.dev.yaml` le pose pour le terminal.
- Une clé secrète versionnée par erreur est compromise : en générer une autre.

## Lancer le projet

**Tout en conteneur** : `docker compose -f compose.dev.yaml up -d --wait`. Interface sur
http://localhost:5173, API sur http://localhost:8000, code monté.

**Ou sur la machine**, base et mail en conteneur :

```bash
docker compose -f compose.dev.yaml up -d --wait db mailpit
cd backend && source venv/bin/activate && python manage.py runserver   # terminal 1
cd frontend && npm run dev                                             # terminal 2
```

Compte administrateur et 30 articles de démonstration en sections Markdown ; relancée, la commande réécrit leur texte sur place (refusée si `DEBUG` vaut faux, sauf avec `--production`) :

```bash
cd backend && python manage.py createsuperuser && python manage.py peupler_articles
# ou : docker compose -f compose.dev.yaml exec backend python manage.py <commande>
```

Mailpit affiche les emails du développement sur **http://127.0.0.1:8025** sans les livrer. Sans
lui, la réinitialisation répond quand même `200` : l'échec ne paraît que dans les journaux.

## Tester

```bash
# backend, depuis backend/, venv activé et base démarrée (crée et détruit test_<POSTGRES_DB>)
DJANGO_SETTINGS_MODULE=config.settings.test python manage.py test
DJANGO_SETTINGS_MODULE=config.settings.test python manage.py test articles.tests.test_liste.NomDuTest.test_cas

# frontend, depuis frontend/, sans base ni API ; un test vit à côté de sa source (<source>.test.ts(x))
npm run lint && npm test && npm run build
```

### Le parcours en navigateur

`npm run test:e2e` pilote Chromium contre la pile de développement debout, avec un compte **actif** :

```bash
cd frontend && npx playwright install chromium     # une fois par machine
docker compose -f compose.dev.yaml up -d --wait
E2E_EMAIL=... E2E_PASSWORD=... npm run test:e2e
npx playwright show-trace test-results/<cas>/trace.zip   # rejoue un échec
```

Trois fichiers : `connexion.spec.ts` (connexion, refus, déconnexion), `inscription.spec.ts`
(inscription, activation dans l'admin Django, première connexion) et `blog.spec.ts` (un
article du brouillon à la suppression, puis recherche et filtre par catégorie). Le compte
`E2E_EMAIL` doit être **superutilisateur** : il active dans l'admin le compte que le parcours
vient d'inscrire. La recherche et le filtre lisent les articles de démonstration
(`docker compose -f compose.dev.yaml exec backend python manage.py peupler_articles`).

Un passage fait six connexions (trois dans `connexion.spec.ts`, deux dans
`inscription.spec.ts`, une dans `blog.spec.ts`) et une inscription : avec les quotas par
défaut, la sixième connexion de la minute reçoit un `429`. En local, poser `THROTTLE_LOGIN=30/min` dans le
`.env` racine, puis relancer la pile ; la CI le pose elle-même. La trace contient le mot de passe en clair : ne pas la transmettre.

### Intégration continue

Sur chaque push et PR vers `preprod` ou `main`. Seul un push sur `main` publie les images sur
GHCR puis déploie (`docs/deploiement.md`) : `docker-images.yml` y appelle `tests.yml`, et la mise
en ligne n'a lieu que si ses trois jobs réussissent.

| Workflow | Ce qu'il lance |
|---|---|
| `tests.yml` | suite Django, migrations à jour, `check`, cohérence des versions (`scripts/verifier-versions.sh`) et `pip-audit` ; lint, Vitest, build, rendu Markdown hors du script d'entrée (`scripts/verifier-paquet-entree.sh`) et `npm audit` ; Playwright sur `compose.dev.yaml` |
| `docker-images.yml` | les deux images (front en cible `prod`), contrôlées par `nginx -t`, un démarrage du front dont six réponses sont comparées (statut et cache), `check --deploy --fail-level WARNING` et un démarrage de l'API sur PostgreSQL jusqu'à `healthy` ; sur `main`, publication des deux images par SHA, puis déploiement ; déploiement et `latest` attendent les tests et les deux publications |

Images `ghcr.io/maximemonnier/weeb-backend` et `weeb-frontend`, étiquetées par SHA et `latest`.
Une image nouvelle sur GHCR est privée : la rendre publique à la main.

## Commandes utiles

### Backend (depuis `backend/`, venv activé)

| Commande | Effet |
|---|---|
| `python manage.py makemigrations` / `migrate` | Crée / applique les migrations |
| `python manage.py purger_contacts` | Supprime les messages de contact de plus de 90 jours (`--dry-run` : compte) |
| `python manage.py peupler_articles --production` | Publie ou réécrit les 30 articles de démonstration sur une base de production ; sans l'option, la commande s'arrête si `DEBUG` vaut faux. Elle s'arrête aussi si le compte `auteur-demo@example.com`, qui signe les articles, est actif ou a un mot de passe |
| `python manage.py flushexpiredtokens` | Purge les jetons expirés de la liste noire |
| `python manage.py purger_quotas` | Efface les quotas expirés, adresses IP comprises, quand le cache est en base (production) |
| `python manage.py check --deploy` | Contrôle la sécurité avant mise en ligne |

### Frontend (depuis `frontend/`)

`npm run dev` · `npm run build` · `npm run lint` · `npm test` · `npm run test:e2e` · `npm run preview`

### Compose (depuis la racine)

| Commande | Effet |
|---|---|
| `docker compose -f compose.dev.yaml up -d --wait` | Pile complète ; `--build` reconstruit |
| `docker compose -f compose.dev.yaml ps` / `logs -f <service>` | État / journaux |
| `docker compose -f compose.dev.yaml exec db sh -c 'psql -U $POSTGRES_USER -d $POSTGRES_DB'` | Console SQL |
| `docker compose -f compose.dev.yaml down` | Supprime les conteneurs, **garde** les données |
| `docker compose -f compose.dev.yaml down -v` | Supprime aussi le volume : **données perdues** (en production, images des articles comprises) |

Deux projets distincts, `weeb` et `weeb-prod`, qui tournent ensemble :

| | développement | production |
|---|---|---|
| services | `db`, `mailpit`, `backend`, `frontend` | `db`, `backend`, `frontend`, `purge` |
| front | Vite, `127.0.0.1:5173`, code monté | nginx, `127.0.0.1:8081` |
| API | `runserver`, `127.0.0.1:8000`, code monté | Gunicorn, `127.0.0.1:8001` |
| base | publiée sur `127.0.0.1:5432` | non publiée |
| mail | Mailpit, SMTP `1025`, interface `8025` | un vrai relais |

### Images Docker (depuis la racine)

```bash
docker build -t weeb-backend ./backend
docker build --target prod -t weeb-frontend --build-arg VITE_API_URL=/api ./frontend
docker build --target dev -t weeb-frontend-dev ./frontend
```

`VITE_API_URL` est écrite dans le JavaScript à la construction : la changer impose de
reconstruire. L'image `dev` exige un volume anonyme sur `/app/node_modules`, sinon le montage du
code masque celui de l'image.

## Déployer

Front et API ne sont publiés que sur `127.0.0.1`. TLS, nginx du serveur, VPS, déploiement
automatique et retour arrière : [`docs/deploiement.md`](docs/deploiement.md).

## Configuration par environnement

| Module de `backend/config/settings/` | Usage |
|---|---|
| `base.py` | commun : lit le `.env`, sans clé secrète, base ni canal d'email |
| `development.py` | `DEBUG` actif, emails vers Mailpit |
| `test.py` | clé factice, emails en mémoire, quotas éteints |
| `production.py` | `DEBUG` faux, HTTPS, TLS exigé vers la base et le relais SMTP |

`manage.py` prend `development`, `wsgi.py` prend `production`. Un autre module se
choisit par `DJANGO_SETTINGS_MODULE` dans le terminal ou le conteneur, jamais dans le `.env`.

## L'API

Base : `http://localhost:8000/api/` en développement, `/api/` en production. Un compte non validé
n'obtient aucun jeton.

Le tableau des routes, avec leur accès, est dans le [rapport technique](docs/rapport-technique.md#gestion-des-permissions).
Recherche : `GET /api/articles/?q=<mots>`, en français, sur les articles publiés.

Chaque article rend ses catégories (`categories`) ; `GET /api/categories/` les liste toutes, et `GET /api/articles/?category=<slug>` filtre la liste. Les catégories se créent dans l'admin.

L'auteur est rendu en « Prénom Nom », jamais par son email. Un article en brouillon (`status: "draft"`) n'est servi qu'à son auteur, qui retrouve tous ses articles par `GET /api/articles/mine/`. Routes protégées :
`Authorization: Bearer <jeton d'accès>`. Messages d'erreur en français, ceux de simplejwt par
`backend/locale/`. Après une modification du `.po`, recompiler le `.mo`, versionné :

```bash
msgfmt --check -o backend/locale/fr/LC_MESSAGES/django.mo backend/locale/fr/LC_MESSAGES/django.po

# sans gettext sur la machine
docker run --rm -v "$PWD/backend/locale:/locale" debian:12-slim sh -c \
  "apt-get update -qq && apt-get install -y -qq gettext && \
   msgfmt --check -o /locale/fr/LC_MESSAGES/django.mo /locale/fr/LC_MESSAGES/django.po && \
   chown $(id -u):$(id -g) /locale/fr/LC_MESSAGES/django.mo"
```

### Les jetons

Accès : 15 minutes, rien ne le révoque avant. Rafraîchissement : 1 jour, et il **tourne** :
chaque `login/refresh/` en rend un neuf et met l'ancien en liste noire. Le client range le
`refresh` reçu ; côté front, `apiFetch` le fait.

### Le mot de passe

8 à 128 caractères, ni courant ni entièrement numérique, avec majuscule, minuscule et chiffre.
Refus : `400` sous la clé du champ, `{"password": ["…"]}`.

### Le débit

Au-delà du quota : `429` avec `Retry-After`. Quotas réglables dans le `.env` ; la lecture des
articles et des commentaires n'est pas limitée.

| Route | Quota par défaut | Compté par | Variable |
|---|---|---|---|
| `POST /api/auth/login/` | 5 par minute | IP | `THROTTLE_LOGIN` |
| `POST /api/auth/register/` | 5 par heure | IP | `THROTTLE_REGISTER` |
| `POST /api/auth/password-reset/` | 3 par heure | IP | `THROTTLE_PASSWORD_RESET` |
| `POST /api/auth/password-reset/confirm/` | 5 par heure | IP | `THROTTLE_PASSWORD_RESET_CONFIRM` |
| `POST /api/auth/password-change/` | 5 par heure | compte | `THROTTLE_PASSWORD_CHANGE` |
| `DELETE /api/auth/account/` | 5 par heure | compte | `THROTTLE_ACCOUNT_DELETE` |
| `POST /api/contact/` | 5 par heure | IP | `THROTTLE_CONTACT` |
| `POST` `PUT` `PATCH /api/articles/` | 20 par heure | compte | `THROTTLE_ARTICLE_WRITE` |
| `POST /api/articles/{id}/comments/` | 10 par heure | compte | `THROTTLE_COMMENT_WRITE` |

## Structure

```
.
├── .env.example, .env.prod.example   # modèles des .env de la racine
├── .nvmrc, .python-version           # versions de Node et de Python, lues par la CI
├── .github/workflows/                # tests, images et déploiement
├── docs/rapport-technique.md         # architecture, dépendances, sécurité, RGPD
├── docs/deploiement.md               # mise en production
├── docs/audits/                      # rapports d'audit
├── docs/journal.md                   # décisions et preuves de chaque lot de correction
├── docs/correction.md                # plan de correction de départ, suivi ensuite par les issues
├── compose.dev.yaml, compose.prod.yaml, compose.vps.yaml
├── scripts/deployer-vps.sh           # déploiement, lancé par la CI
├── scripts/verifier-versions.sh      # compare les copies des versions
├── scripts/verifier-paquet-entree.sh # garde le rendu Markdown hors du premier script
├── backend/
│   ├── config/                       # settings/, urls.py, views.py (/health/)
│   ├── accounts/  articles/  comments/  contact/
│   ├── locale/                       # traductions de simplejwt
│   ├── docker-entrypoint.sh          # migrations, table des quotas, statiques
│   └── healthcheck.py                # sonde du conteneur
└── frontend/                         # détail dans frontend/README.md
    ├── nginx.conf                    # image prod : site, /static/ et /media/
    ├── securite.conf                 # en-têtes de sécurité, inclus par nginx.conf
    ├── e2e/                          # parcours Playwright
    └── src/                          # components/{ui,common}, pages, hooks, lib (api.ts, tokens.ts)
```

## Contribuer

- Une branche par issue, depuis `origin/preprod` : `<numéro>-description-en-kebab-case`.
- Commits en français, préfixés `feat`, `fix`, `refactor`, `test`, `docs`, `chore` ou `ci`.
- PR vers `preprod`, puis `preprod` fusionnée dans `main`.
- Toute variable d'environnement lue par le code figure dans son `.env.example`.

## Résolution de problèmes

| Symptôme | Cause et remède |
|---|---|
| `DJANGO_SECRET_KEY est absente ou vide` | `.env` absent ou incomplet : reprendre *Installation* |
| `required variable POSTGRES_DB is missing a value` | même cause, côté Compose |
| `no configuration file provided` | commande Compose sans `-f` |
| `Connection refused` vers la base | base arrêtée : `docker compose -f compose.dev.yaml up -d --wait db` |
| Connexion refusée après un changement de `POSTGRES_USER`/`DB` | ils ne servent qu'à créer le volume : `down -v` (**données perdues**), `up`, `migrate` |
| Port déjà utilisé | changer la variable de port du `.env` ; en production, reporter dans le `proxy_pass` |
| Inscrit mais impossible de se connecter | compte créé inactif : l'activer dans `/admin/` |
| La réinitialisation n'envoie rien | compte inconnu, inactif, ou envoi raté : réponse identique. En développement, voir Mailpit |
| `env file .env.prod not found` | `cp .env.prod.example .env.prod` |
| Backend `unhealthy` | `logs backend`, puis `curl -H 'X-Forwarded-Proto: https' http://127.0.0.1:8001/health/` : `503` base injoignable. Sans `127.0.0.1` dans `DJANGO_ALLOWED_HOSTS`, ou sans `DJANGO_BEHIND_PROXY` à `1`, le conteneur ne démarre pas : `logs backend` le dit |
| L'API de production répond `301` | attendu sans nginx : ajouter `-H 'X-Forwarded-Proto: https'` |
| Admin sans style en production | le volume `static_data` n'atteint pas le front |
| `EACCES` sur `frontend/node_modules` | dossier vide laissé par la pile : `rmdir frontend/node_modules` |
| `Permission denied` en créant un fichier depuis un conteneur | uid 1001 et 1000 : lancer la commande depuis le venv |
| `docker-entrypoint.sh` ou `healthcheck.py` modifié sans effet | copiés dans l'image : `up -d --build --wait` |
| Erreur CORS | ajouter l'origine exacte, port compris, à `CORS_ALLOWED_ORIGINS`, puis redémarrer Django |
