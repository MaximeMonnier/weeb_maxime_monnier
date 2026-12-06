# Audit — serveur, intégration continue, scripts et Compose (2026-12-06)

## 1. Portée

- **Dossiers** : `backend`, `.github`, `scripts`, `compose.dev.yaml`, `compose.prod.yaml`, `compose.vps.yaml`.
- **Commit audité** : `651c17b619cbbd28e0bd2bbfeafbb4cc620ca975` (`origin/preprod`), pas l'arbre de travail.
- **Taille** : 116 fichiers, 7 638 lignes (fichiers de verrou exclus) ; les dix `.jpg` de
  `backend/articles/couvertures_demo/` et `django.mo` sont binaires, non relus.
- **Zones et relecteurs** (trois, en contexte neuf) :
  - A — `accounts`, `comments`, `contact`, `locale` : 2 944 lignes ;
  - B — `articles` : 2 749 lignes ;
  - C — `config`, image backend, Compose, CI, scripts : 1 945 lignes.
- **Grille** : conventions du projet (architecture backend, Docker, commentaires de code).
- **Lecture seule constatée** : branche `preprod`, `HEAD` `651c17b`, arbre propre, avant et après.
- **Hors portée** : `frontend` (12 774 lignes), `docs` et fichiers racine (`README.md`,
  `journal.md`, `correction.md`, `.env*.example` : 6 311 lignes).
- **Zone suivante** : `frontend`, la plus exposée de ce qui reste (écrans, appels à l'API, nginx du front).

## 2. État laissé

Sans objet (audit).

## 3. Constats

### 🟠 Majeurs

**🟠 1. La CI ne bloque pas sur les alertes de sécurité de production** — `.github/workflows/docker-images.yml:88`
- Ce qui ne va pas : `python manage.py check --deploy` tourne sans `--fail-level WARNING`. Django
  n'échoue par défaut que sur une erreur ; un `DEBUG`, un `SECURE_SSL_REDIRECT` ou un
  `SESSION_COOKIE_SECURE` qui régresse ne sort qu'en alerte (W018, W008, W012), et l'étape reste verte.
- Déclencheur : job « image backend » à chaque push ou PR vers `preprod` ou `main`.
- Preuve : `git grep -n -E "check --deploy|fail-level|SILENCED" 651c17b -- .github backend` →
  `docker-images.yml:74` (commentaire) et `:88` seuls ; aucun `--fail-level`, aucun `SILENCED_SYSTEM_CHECKS`.
- Correction : `check --deploy --fail-level WARNING`, et taire W021 (HSTS preload, voulu tant que
  la pile est sur `localhost`) par `SILENCED_SYSTEM_CHECKS` dans `production.py`, motif à l'appui.
- **Vérifié.**

**🟠 2. Un commentaire affirme une protection que la surcouche du VPS retire** — `compose.prod.yaml:51`, `compose.vps.yaml:6-15`
- Ce qui ne va pas : « 127.0.0.1 seul : c'est ce qui borne DJANGO_BEHIND_PROXY=1 » est faux sur
  le VPS : `compose.vps.yaml` retire les ports (`!reset []`) et branche l'API sur le réseau `web`,
  partagé avec d'autres piles. Tout conteneur de `web` joint `weeb-backend:8000` directement et
  forge `X-Forwarded-Proto` et `X-Forwarded-For` ; avec `NUM_PROXIES=1`, il change d'adresse à
  chaque requête et échappe aux quotas.
- Déclencheur : un conteneur voisin sur `web` (compromis ou mal configuré).
- Preuve : `git show 651c17b:compose.vps.yaml` (ports retirés, réseau `web` externe) ;
  `git grep -n "127.0.0.1 seul" 651c17b -- compose.prod.yaml` → l. 51.
- Correction : nuancer le commentaire (vrai hors VPS) ; dans `docs/deploiement.md`, nommer le
  risque ; à terme, un réseau dédié nginx ↔ weeb au lieu de `web`.
- **Vérifié** pour le code ; l'exploitation suppose un voisin hostile.

**🟠 3. Le mot de passe n'a pas la même règle par l'API et par l'admin** — `backend/accounts/serializers.py:20,53,79,80,95,107`
- Ce qui ne va pas : chaque champ de mot de passe de l'API est un `CharField` DRF (ou le
  `PasswordField` de simplejwt, qui en hérite) : il retire les espaces des bords et borne à 128.
  L'admin et `manage.py changepassword` gardent les espaces (`strip=False`) et n'ont pas de borne.
  Un mot de passe posé par l'admin avec un espace final, ou de plus de 128 caractères, ne permet
  plus de se connecter par `/login` (401, ou 400).
- Déclencheur : un administrateur change ou pose un mot de passe dans l'admin, puis le membre se connecte.
- Preuve : `git grep -n -E "CharField|PasswordField|trim_whitespace" 651c17b -- backend/accounts/serializers.py`
  → aucun `trim_whitespace` ; `rest_framework/fields.py:729` → `trim_whitespace` vaut `True` par
  défaut ; `PasswordField` de simplejwt (`serializers.py:20-27`) n'y touche pas.
- Correction : `trim_whitespace=False` sur chaque champ de mot de passe (et côté front, ne plus
  retirer les espaces du mot de passe), plus un validateur de longueur maximale dans
  `AUTH_PASSWORD_VALIDATORS` pour que l'admin borne aussi.
- **Vérifié.**

### 🟡 Mineurs

Zone A — comptes, commentaires, contact

4. 🟡 `accounts/views.py:132,221`, `accounts/serializers.py:65,113,126` — le verrou de la ligne du
   compte (`select_for_update`) est écrit cinq fois, et trois commentaires « Verrou partagé
   avec… » en donnent des listes différentes. Correction : une méthode du manager
   (`CustomUser.objects.verrouiller(...)`), participants dits une fois. Vérifié (`git grep -n select_for_update`).
5. 🟡 `comments/admin.py:7-14` — ni `readonly_fields` ni `raw_id_fields` : l'équipe peut réécrire
   le texte ou changer l'auteur d'un commentaire, contre la règle jumelle de
   `CommentModerationSerializer` ; la fiche charge tous les comptes et articles. Correction :
   `readonly_fields = ("article", "author", "content", "created_at")`. Vérifié.
6. 🟡 `accounts/views.py:104-108` — un compte suspendu par l'admin qui se réinscrit reçoit « votre
   compte attend sa validation ». Correction : texte neutre, ou distinguer `last_login is None`. Vérifié.
7. 🟡 `accounts/views.py:194` — la réinitialisation ne filtre que `is_active=True` : un compte dont
   l'admin a retiré le mot de passe s'en redonne un par `/forgot-password` (Django l'écarte, lui).
   Correction : écarter `has_usable_password() == False`, réponse neutre inchangée, ou écrire que
   c'est voulu. Vérifié pour le code ; intention supposée.
8. 🟡 `comments/views.py:29,43` — l'article est lu dans `initial()` sans verrou ; supprimé entre
   la lecture et l'insertion, la clé étrangère lève une `IntegrityError` rendue en 500. Correction :
   relire l'article sous `select_for_update()` dans `perform_create`, 404 sinon. Vérifié par
   lecture, course non rejouée.
9. 🟡 Règles jumelles front/API sans test : classes de complexité du mot de passe
   (`validators.py:11-12` contre `lib/validationRules.ts`) et routes `/auth/` à jeton
   (`ROUTES_AUTH_PROTEGEES` de `frontend/src/lib/api.ts:22` contre `accounts/urls.py:23-25`).
   Correction : deux tests dans `ReglesJumellesTests`. Vérifié.
10. 🟡 Aide de test recopiée : la connexion pour obtenir des jetons est réécrite cinq fois
    (`test_compte.py:185`, `test_jetons.py:61`, `test_mot_de_passe.py:124,186`,
    `test_reinitialisation.py:128`), contre la convention des aides de test du backend. Correction :
    `se_connecter()` dans `config/outils_de_test.py`. Vérifié.
11. 🟡 Chemins sans test : refresh d'un compte désactivé (401 promis par `RefreshSerializer`) ;
    `uid` non base64 à la confirmation (`views.py:222`). Vérifié.
12. 🟡 `comments/models.py:36` — commentaire faux : il dit que l'auteur montrerait son email dans
    l'admin, alors que `CommentAdmin` l'affiche déjà, joint par `list_select_related`. Vérifié.
13. 🟡 `accounts/views.py` (272 lignes) mêle rédaction des emails et vues. Découpage :
    `send_account_mail`, `send_password_reset_link`, `send_registration_attempt_notice` vers
    `accounts/emails.py` ; `set_password_and_revoke` vers `models.py`. Vérifié.

Zone B — articles

14. 🟡 `docs/deploiement.md:118` — `location /admin/` sans `client_max_body_size` : nginx borne à
    1 Mo par défaut, alors que l'admin promet les 5 Mo de l'API pour une couverture. Jumeau de la
    règle des 5 Mo resté en arrière. Correction : `client_max_body_size 6m;` sous `/admin/`, dans
    la doc et sur le VPS. Supposé (configuration du VPS hors dépôt).
15. 🟡 `articles/models.py:73,83` — `published_at` est calculé, mais le blog trie et date par
    `created_at` : un ancien brouillon publié sort à sa date de création. #515 l'a écarté sans
    issue. Correction : trier et dater par `published_at`, ou écrire la décision au-dessus de
    `ordering`. Vérifié.
16. 🟡 `test_couverture.py:187` — `assertTrue(storage.exists(...))` sans
    `captureOnCommitCallbacks` : `on_commit` ne s'exécute pas, l'assertion ne prouve rien par
    l'API. Correction : envelopper `modifier()` dans `captureOnCommitCallbacks(execute=True)`. Vérifié.
17. 🟡 `peupler_articles.py:199-251` — `handle()` fait 53 lignes et mêle quatre tâches ; noms
    anglais et français mêlés. Découpage : `demo_articles()`, `synchroniser(...)`, `handle` garde
    la garde DEBUG et le nettoyage. Vérifié.
18. 🟡 `peupler_articles.py:216` et docstring de `ranger` (l. 172-173) — `published` contient aussi
    les brouillons de démo ; le nom et la docstring trompent. Correction : renommer. Vérifié.
19. 🟡 `peupler_articles.py:155` — `attach_cover` copie les JPEG sans passer par
    `preparer_couverture`, troisième porte de la règle des couvertures que `couverture.py:1`
    ne nomme pas. Correction : passer par `preparer_couverture`, ou nommer l'exception. Vérifié.
20. 🟡 `articles/signals.py:18-33` — l'ancienne image est lue sans verrou : deux PATCH simultanés
    de couverture laissent une image orpheline. Sans chemin aujourd'hui (le front bloque le double
    envoi). Supposé.
21. 🟡 `articles/views.py:80-83` — le vecteur de recherche est recalculé pour chaque article trouvé
    à chaque `?q=` ; coût faible au volume actuel. Correction : colonne tsvector générée et indexée.
    Supposé.

Zone C — configuration, image, CI, scripts

22. 🟡 `config/tests.py:294` — `assertNotIn(code, (401, 403))` tient pour ouverte une route qui
    répond 500, 404 ou 405. Correction : exiger aussi `code < 500` et `!= 405`. Vérifié.
23. 🟡 L'image de production n'est jamais démarrée en CI : l'entrypoint (migrate,
    createcachetable, collectstatic) et la sonde sous `SECURE_SSL_REDIRECT` ne sont exercés qu'au
    déploiement. Correction : un `docker run` de l'image avec un postgres de service jusqu'à
    `healthy` dans `docker-images.yml`. Vérifié.
24. 🟡 `127.0.0.1` doit figurer dans `DJANGO_ALLOWED_HOSTS` pour la sonde ; écrit à trois endroits
    (`healthcheck.py:8`, deux `.env*.example`), contrôlé nulle part. Correction : refus de démarrer
    dans `production.py`, et un test. Vérifié.
25. 🟡 `base.py:228` — `DEFAULT_FROM_EMAIL` retombe sur `no-reply@weeb.local` en production, alors
    que ses voisines y sont exigées ; la docstring « aucun repli » de `production.py:1` est fausse.
    Correction : `env_required` en production, docstring rectifiée. Vérifié.
26. 🟡 `production.py:62` relit `env_list('DJANGO_ADMINS')`, déjà lu dans `base.py:234`. Vérifié.
27. 🟡 `tests.yml:32-34` et `:48-50` — identifiants PostgreSQL écrits deux fois sans contrôle.
    Correction : ancre YAML, ou contrôle dans `verifier-versions.sh`. Vérifié.
28. 🟡 `tests.yml:145` — `THROTTLE_REGISTER=30/hour` relevé sans motif (le parcours e2e ne fait
    qu'une inscription). Correction : retirer ou justifier. Supposé.
29. 🟡 `compose.prod.yaml` — aucun `logging:` : les journaux `json-file` grossissent sans borne sur
    le VPS. Correction : `max-size`/`max-file`. Supposé (`daemon.json` du VPS non lu).
30. 🟡 `scripts/deployer-vps.sh` — aucun verrou : un lancement à la main pendant un déploiement CI
    se chevauche. Sans chemin aujourd'hui. Correction : `flock`. Vérifié.
31. 🟡 Workflows — `actions/checkout` sans `persist-credentials: false`
    (`docker-images.yml:47`, `tests.yml:55,97,136`) ; `packages: write` accordé aussi aux PR
    (`docker-images.yml:25`). Correction : `persist-credentials: false`, publication dans un job
    réservé au push sur `main`. Vérifié.
32. 🟡 `config/tests.py` (415 lignes) dépasse le seuil de 400 lignes des conventions du backend. Découpage en
    paquet `config/tests/` : santé, journaux, réglages de production, rapport d'erreurs, contrôle
    d'accès et quotas, règles jumelles. Vérifié.

Toutes zones — tests recouverts (une cause)

33. 🟡 Tests recouverts, à retirer (un autre test mène déjà le même scénario) :
    - par la matrice `ControleDAccesTests` (`config/tests.py`) : `test_acces.py:34`
      (création anonyme 401), `:276` et `:292` (autre membre 403), `test_compte.py:224`
      (`AccountDeleteTests.test_un_visiteur_est_refuse`), `test_moderation.py:50`
      (`test_un_autre_membre_recoit_403`) — garder la matrice ;
    - par `ArticleSignatureTests` (`test_liste.py`) : `test_acces.py:22` et `:28` (liste et détail
      ouverts au visiteur) ;
    - `ThrottleScopeTests` (`config/tests.py:319`) : 7 de ses 9 routes recouvertes par les tests
      de 429 de chaque app ; la réduire à `register` et `password_reset`, seules sans 429, ou leur
      écrire un 429 et retirer la classe.
    Vérifié.

## 4. Ce qui tient

- **Structure** : une app par domaine ; permissions explicites sur chaque vue publique ; auteur
  injecté par `perform_create` ; `fields` explicites ; `os.environ` lu par les seuls `env_*` ; les
  trois absences voulues de `base.py` en place ; image en deux étapes, non root, épinglée.
- **Doublons** : `ACTIONS_DE_LISTE` et `visibles_par` écrits une fois ; Compose autonomes par choix.
- **Requêtes** : `select_related`, `prefetch_related`, `defer("content")` et annotation de
  l'extrait présents et mesurés ; index GIN employé (test `explain`) ; migrations réversibles et
  sûres ; liste des commentaires jointe et paginée.
- **Cache** : fenêtre des emails correcte ; compteurs de quota en base partagés ; couches de
  l'image bien ordonnées.
- **Sécurité** : réponses neutres de la réinitialisation (#68) respectées ; quotas déclarés ;
  révocation JWT par ses trois pièces ; brouillon d'autrui en 404 ; couverture réencodée sans
  EXIF sous un nom tiré au hasard ; aucun email publié ; `DEBUG`, `ALLOWED_HOSTS`, proxy et
  `NUM_PROXIES` liés et testés ; publication GHCR limitée au push sur `main` ; SHA validé.
- **Tests** : courses concurrentes réellement rejouées ; matrice d'accès exhaustive contre le
  routage réel ; règles jumelles longueurs, statuts, formats testées front/back.
- **Concurrence et entrées hostiles** : jetons et ancien mot de passe vérifiés sous verrou ;
  champs forgés (`is_hidden`, `author`, `published_at`, `is_staff`) ignorés ; `Host` forgé coupé
  par le `default_server` du nginx du serveur.
- **Conventions du projet contre le code** : vues, scopes, helpers, réglages JWT, `LOCALE_PATHS`, HSTS à 0
  dans `.env.prod.example`, `deployer-vps.sh` et `docs/deploiement.md` cités existent et
  correspondent ; aucune règle périmée hors #561, déjà ouverte.

## 5. Retiré à la contre-vérification

1 retiré comme déjà connu : la liste des catégories non paginée absente des conventions du
projet (#561). Déjà connus, non recomptés par les relecteurs : #542, #562, #563, #568, #583,
#587, et les deux « Mesures prévues » de `docs/deploiement.md` (sauvegarde avant migration, clé
SSH non restreinte). Trois groupes de tests recouverts fusionnés en un (n° 33). Aucune entrée de
`AMELIORATIONS.md` : le fichier n'existe pas au commit audité.

## Ce que l'audit ne prouve pas

- Rien n'a été exécuté : ni tests, ni build, ni conteneur ; les courses et les coûts annoncés sont lus, pas rejoués.
- Les relecteurs connaissent les mêmes conventions que l'auteur du code : ils peuvent partager ses angles morts.
- Aucun constat sur un axe ne veut pas dire aucun défaut.

## Suite

Corrections menées par l'epic #593 (tickets #594 à #601) ; constats 20 et 21 écartés.
