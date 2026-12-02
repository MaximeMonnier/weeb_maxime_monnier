# Audit du dépôt Weeb — 30 novembre 2026

## 1. Portée

- Dossiers et fichiers : `backend frontend .github scripts compose.dev.yaml compose.prod.yaml compose.vps.yaml README.md docs`.
- Commit lu : `8059d6af1fb341e043e246914268e047f2bda8eb` (`origin/preprod`).
- Taille : 186 fichiers, 14 379 lignes (verrous exclus ; 15 images non relues).
- Référence : les règles d'architecture, de sécurité et de style du projet.
- Déjà connu : `AMELIORATIONS.md` au commit ; issues ouvertes #360, #371, #372, #373, #374, #375.
- Cinq relectures indépendantes, une par zone :

| Zone | Fichiers | Lignes |
|---|---|---|
| Backend — comptes et configuration | `accounts/`, `config/`, `manage.py`, `requirements.txt`, `locale/` | ~2 300 |
| Backend — articles et contact | `articles/`, `contact/` | ~1 850 |
| Frontend — socle et pages de compte | `lib/`, `hooks/`, `ui/Input`, `ui/Alert`, formulaires de connexion, d'inscription et de contact, pages de compte, `App`, `routes`, `main` | ~3 700 |
| Frontend — blog, navigation, vitrine | `pages/Blog/`, `common/Blog`, navigation, pied de page, accueil, `ui/` d'affichage, `index.css`, pages vitrine | ~4 000 |
| Conteneurs, CI, déploiement, documentation | workflows, Compose, Dockerfiles, `nginx.conf`, outillage du front, `e2e/`, `scripts/`, README, `docs/` | ~2 450 |

## 2. Bilan

| Gravité | Nombre |
|---|---|
| 🔴 | 1 |
| 🟠 | 11 |
| 🟡 | 86 |

Aucun défaut de sécurité exploitable par un visiteur, aucune fonction cassée pour l'utilisateur : pas d'issue immédiate.

## 3. Constats

Format : gravité · `fichier:ligne` · défaut · preuve · correction · vérifié ou supposé.

### 🔴 Critique

**R1. Règles de validation recopiées entre formulaires (règle « une règle, un endroit »)**
- `frontend/src/components/common/Blog/FormArticle.tsx:52` et `frontend/src/components/common/Contact/FormContact.tsx:58` écrivent chacun `trim().length < 10`. La règle email (requis + `isValidEmail` + messages) est écrite trois fois (`FormLogin.tsx:27-31`, `FormSubscribe.tsx:42-54`, `FormContact.tsx:38-50`), et la règle prénom et nom deux fois (`FormSubscribe`, `FormContact`). Règle du projet : une règle de validation présente dans deux formulaires va dans `lib/validationRules.ts`.
- Côté serveur, aucun minimum : `backend/articles/serializers.py:79` et `backend/contact/serializers.py:13` ne bornent que le maximum. Un script publie un article d'un caractère.
- Preuve : `git grep -n -E "< 10|min_length" 8059d6a -- backend frontend/src` → les deux formulaires seuls. `git grep -n -E "L'email (est requis|n'est pas valide)|Le (prénom|nom) est requis" 8059d6a -- frontend/src/components` → trois et deux copies.
- Correction : `regleTexteMinimal`, `regleEmail` et `regleRequise` dans `lib/validationRules.ts`, lues par chaque formulaire ; `min_length: 10` dans les deux `extra_kwargs` du serveur, avec un test.
- Vérifié. Pas d'issue immédiate : rien n'est cassé, c'est une règle du projet qui est violée.

### 🟠 Majeurs

**M1. L'admin Django contourne le contrôle des couvertures** — `backend/articles/admin.py:5-13`
- `ArticleAdmin` garde le formulaire par défaut du modèle (`ImageField`), sans passer par `CouvertureField`. Une image envoyée par l'admin n'est pas réencodée en WebP et garde EXIF et XMP (GPS compris), contre la promesse de `frontend/src/pages/Privacy.tsx:33-35`. Elle n'a pas non plus de limite de 5 Mo, accepte GIF, BMP et TIFF, et garde le nom reçu. Un `.gif` serait en plus servi en 404 : `frontend/nginx.conf:92` ne sert que `jpe?g|png|webp`.
- Preuve : `git show 8059d6a:backend/articles/admin.py` montre un admin sans `form` ni `formfield_overrides`.
- Correction : un `ModelForm` d'admin dont `clean_cover` passe par la même validation et le même réencodage (fonction extraite de `CouvertureField`), et un test qui poste une image avec GPS par l'admin.
- Vérifié.

**M2. Aucun test ne charge les réglages de production** — `backend/config/settings/production.py:14-19, 58-63, 79-84`
- Le correctif des quotas (`NUM_PROXIES`, commit 367339f) et les deux arrêts `ImproperlyConfigured` peuvent disparaître sans qu'aucun test tombe.
- Preuve : `git grep -l -E "settings\.production|NUM_PROXIES|--deploy" 8059d6a -- backend .github` → `Dockerfile`, `asgi.py`, `production.py` et `wsgi.py` seulement ; `config/tests.py` n'a que `HealthTests`, `JournauxTests`, `RapportDErreurTests` et `ControleDAccesTests`.
- Correction : un `SimpleTestCase` qui recharge le module sous `patch.dict(os.environ)`, comme `JournauxTests` pour `base.py`. Il vérifie `NUM_PROXIES` à 1 et à 0, `SECURE_PROXY_SSL_HEADER`, et le refus si `DJANGO_ALLOWED_HOSTS` ou `DJANGO_ADMINS` est vide.
- Vérifié.

**M3. La CI ne contrôle ni les migrations ni `check`** — `.github/workflows/tests.yml:18-75`
- Seuls `manage.py test` et `pip-audit` tournent : pas de `makemigrations --check`, ni de `check`, ni de `check --deploy`. Seule la vérification locale avant envoi en lance deux. Une migration oubliée passe la CI et part en production.
- Preuve : `git grep -n -E "makemigrations|manage.py check" 8059d6a -- .github backend scripts` → vide.
- Correction : `python manage.py makemigrations --check --dry-run` et `python manage.py check` dans le job backend, puis `check --deploy` sous `config.settings.production` avec des variables factices (lié à M2).
- Vérifié.

**M4. Deux contrôles de CI portent le nom de ceux qu'exige `main`** — `.github/workflows/docker-images.yml:19`
- `name: ${{ matrix.image }}` produit des contrôles nommés `backend` et `frontend`, comme les jobs de `tests.yml:18,77`. Le ruleset de `main` exige `backend`, `frontend` et `e2e` par leur nom seul : une image construite peut tenir lieu de la suite Django ou de la suite Vitest.
- Preuve : `gh api repos/MaximeMonnier/weeb_maxime_monnier/rules/branches/main` → `required_status_checks: backend, frontend, e2e`.
- Correction : `name: image ${{ matrix.image }}`.
- Collision vérifiée ; la façon dont GitHub départage deux contrôles du même nom est supposée.

**M5. Le déploiement n'a aucun retour arrière** — `scripts/deployer-vps.sh:21-36`
- `IMAGE_TAG` est réécrit dans `.env` avant le `up`. Si le `up` échoue, les conteneurs déjà recréés restent malades, `.env` pointe sur le SHA cassé, et seuls les journaux du backend sont affichés.
- Correction : retenir l'ancien `IMAGE_TAG`, le remettre et relancer `up` en cas d'échec ; journaux de `backend` et `frontend`.
- Script vérifié, effet sur la pile supposé.

**M6. `DJANGO_ALLOWED_HOSTS` absente de `.env.prod.example`** — `.env.prod.example`, `README.md:171`
- Le README demande que la variable contienne le domaine, mais le modèle n'a pas la ligne. La production hérite alors de `localhost,127.0.0.1,[::1]`, passe le contrôle « non vide » de `production.py:14`, la sonde reste verte, et chaque requête sur le domaine reçoit un 400. C'est le piège déjà connu pour `EMAIL_HOST`, que le modèle évite en gardant sa ligne.
- Preuve : `git show 8059d6a:.env.prod.example` n'a aucune ligne `DJANGO_ALLOWED_HOSTS`.
- Correction : `DJANGO_ALLOWED_HOSTS=remplace-moi.fr,127.0.0.1` dans le modèle, et la ligne au tableau du README.
- Vérifié.

**M7. Commentaire faux sur l'origine de `VITE_API_URL`** — `frontend/src/lib/api.ts:8`
- Il dit « Lue dans frontend/.env, jamais celui de la racine ». Or l'image de production la reçoit du `.env` racine, en argument de build.
- Preuve : `git grep -n VITE_API_URL 8059d6a -- compose.prod.yaml frontend/Dockerfile` → `compose.prod.yaml:123` (`${VITE_API_URL:?absente du .env de la racine…}`), `Dockerfile:36-37`.
- Correction : « absolue dans frontend/.env pour `npm run dev` ; `/api` en argument de build, depuis le .env racine, pour l'image ».
- Vérifié.

**M8. La route `/reset-password` n'a pas de garde côté front** — `frontend/src/pages/ResetPassword.test.tsx:14`
- Le test déclare sa propre `<Route path="/reset-password">` au lieu de lire `ROUTES`. Renommer la route ou ses paramètres `uid` et `token` laisse tout vert, alors que le lien envoyé par `backend/accounts/views.py:44` casse.
- Preuve : `git show 8059d6a:frontend/src/pages/ResetPassword.test.tsx` ; `ROUTES` n'est lu que par `Footer.test` et `NavBar.test`.
- Correction : monter l'élément de l'entrée de `ROUTES` dont le chemin vaut `/reset-password`.
- Vérifié.

**M9. Le lien mort et le lien incomplet ne sont pas testés** — `frontend/src/pages/ResetPassword.tsx:65-72, 84-94`
- La traduction « Ce lien est invalide ou a déjà servi » a une condition subtile (un 400 sans `new_password`), et la branche sans `uid` ni `token` existe aussi. Aucun test ne passe par ces deux chemins.
- Preuve : `git grep -n -E "Ce lien est (invalide|incomplet)" 8059d6a -- frontend/src` → `ResetPassword.tsx` seul.
- Correction : trois cas — 400 `{detail}` (lien mort affiché), 400 `{new_password}` (refus sous le champ), pas d'`uid` (texte et lien de reprise).
- Vérifié.

**M10. Les logos de marque sont invisibles en thème clair** — `frontend/src/assets/svg/1.svg` à `5.svg`, `frontend/src/components/ui/Logo/LogoBanner.tsx:33`
- Les cinq SVG sont dessinés en `fill="white"` et posés par `<img>` (pas de `currentColor`), dans une section sans fond, sur `--color-surface` blanc.
- Preuve : `git grep -n -o -E 'fill="[^"]+"' 8059d6a -- frontend/src/assets/svg` → `white` dans les cinq fichiers ; ni fond ni filtre dans `LogoBanner` ou `BrandBanner`.
- Correction : SVG importés comme composants en `fill="currentColor"`, couleur `text-ink-soft`.
- Vérifié en lecture ; rendu non vu.

**M11. Contrastes sous 4,5:1** — `frontend/src/index.css:16-18, 56, 61` et `buttonClasses.ts` (variante `primary`)
- `ink-muted` et `ink-caption` sur fond clair : 2,9:1 (titres de colonnes du pied de page à 11 px, `Footer.tsx:74` ; dates de mise à jour, `Privacy.tsx:20`, `Terms.tsx:21`). `ink-muted` en sombre : 3,4:1. Texte blanc des boutons `primary` sur l'accent sombre : 3,2:1.
- Preuve : calcul OKLCH → sRGB → luminance WCAG sur les valeurs du `@theme`, relancé ici (2,87 ; 3,41 ; 3,24). Défaut distinct de la question de la palette d'`AMELIORATIONS.md`, qui demandait cette mesure sans la faire.
- Correction : éclaircir ou foncer `ink-caption` et `ink-muted`, assombrir l'accent sombre, et ajouter à `index.css.test.ts` un test de contraste sur `PALETTES`.
- Vérifié par calcul.

### 🟡 Mineurs

Regroupés par zone, puis par fichier. « (s) » : supposé ; sans marque : vérifié, par lecture du code ou par la commande citée.

#### Backend — comptes et configuration

1. `backend/config/settings/base.py:69-72, 224` et `production.py:14, 22, 58, 79, 84` : `DEBUG`, `ALLOWED_HOSTS` et `CORS_ALLOWED_ORIGINS` de `base.py` sont redéfinis par les trois environnements, donc jamais lus. Le commentaire de `base.py:69` décrit une valeur sans effet. `production.py` relit `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` et `ADMINS` à l'identique, et lit deux fois `DJANGO_BEHIND_PROXY`. Correction : retirer les lignes mortes, lire le proxy une fois.
2. `backend/config/wsgi.py:5` : commentaire faux (« seul un serveur d'application charge ce fichier », alors que `runserver` lit `WSGI_APPLICATION`). `backend/config/asgi.py` n'est chargé par rien (`gunicorn config.wsgi`) : le retirer, avec sa mention au README, ou l'assumer.
3. `backend/config/urls.py:17` : commentaire périmé (« la production servira les médias autrement »), alors que `frontend/nginx.conf:92,100` les sert déjà.
4. `backend/accounts/serializers.py:62-66, 81-85` et `views.py:157, 180` : la vérification du mot de passe actuel est écrite deux fois, avec le même commentaire, et le commentaire du quota est recopié dans deux vues. Correction : une fonction partagée.
5. `backend/accounts/tests.py` (980 lignes, 16 classes) : découper en paquet `accounts/tests/` (réinitialisation, mot de passe, jetons, concurrence, compte, outils). `ThrottleScopeTests` (`:414`) contrôle trois apps : sa place est `config/tests.py`. Préalable : la convention actuelle veut « un `tests.py` par app », à modifier d'abord.
6. Aides de test recopiées : `compte()` (`config/tests.py:157`) = `membre()` (`articles/tests.py:31`) ; `contact/tests.py:129-136` refait le compte et le Bearer ; `create_user` appelé 13 fois en entier dans `accounts/tests.py` ; l'extraction du lien de réinitialisation recopiée 3 fois (`:87, :192, :306`) ; `rafraichir` définie 5 fois. Correction : un module d'aides partagé.
7. `backend/config/settings/production.py:31-38` : `DatabaseCache` fait un `SELECT COUNT(*)` à chaque écriture et n'efface les expirés qu'au-delà de `MAX_ENTRIES` (100 000). Correction : abaisser `MAX_ENTRIES`, ou purger les entrées expirées dans le service `purge`. Coût vérifié, impact actuel (s).
8. `backend/accounts/views.py:139-150` : le jeton de réinitialisation est vérifié hors du verrou. Deux confirmations simultanées du même lien passent, alors que l'email le dit « à usage unique ». Distinct des deux courses de #371. Correction : revérifier `check_token` sous `select_for_update`, dans la transaction. Exploitation (s), marginale.
9. `backend/config/settings/base.py` : `PASSWORD_RESET_TIMEOUT` absent, le lien vaut 3 jours (défaut Django), et une connexion ne l'invalide pas (`UPDATE_LAST_LOGIN: False`). Correction : `PASSWORD_RESET_TIMEOUT = 3600`, et la durée dans l'email.
10. `backend/accounts/serializers.py:24` et `backend/contact/serializers.py:10` : l'inscription et le contact renvoient au visiteur anonyme un `id` séquentiel (le nombre de comptes, le nombre de messages), que le front ne lit pas. `contact/tests.py:107` fige ce renvoi. Correction : retirer `id` des réponses publiques.
11. Tests recouverts (comptes et configuration). À retirer : `accounts/tests.py:112` et `:231` (à garder : `:135`), `:217` (à garder : `:609`), `:519` (à garder : `:834`), `:790` (à garder : la matrice de `config/tests.py:198`), et `config/tests.py:217` (à garder : `:201` et `articles/tests.py:86`).
12. Docstrings et noms trompeurs : `accounts/tests.py:178` (quatre routes reçoivent un mot de passe, pas deux), `:245` (parle de la confirmation, teste l'inscription), `config/tests.py:93` (envoie `old_password` pour `current_password`).
13. Borne de 128 caractères (`accounts/serializers.py:14`) sans jumeau dans `frontend/src/lib/validationRules.ts`. Le README annonce « 8 à 128 », et le projet exige que les deux côtés acceptent les mêmes mots de passe. La complexité est recopiée (`validators.py:11`, `validationRules.ts:8`) sans test qui compare les deux côtés. Correction : `PASSWORD_MAX_LENGTH` côté front, et `validationRules.test.ts` qui reprend les cas du backend (voir aussi n° 31).

#### Backend — articles et contact

14. `backend/contact/views.py:9` : `queryset = Contact.objects.all()` est mort (`CreateAPIView` ne le lit pas).
15. La règle « est l'auteur » est écrite deux fois : `articles/permissions.py:10` et `articles/serializers.py:85`. Correction : `Article.est_ecrit_par(user)`.
16. `backend/articles/views.py:9` et `:36-37` : trois lignes de commentaire disent la même chose. Garder celles de `get_queryset`.
17. `backend/articles/tests.py` (1 046 lignes) : découper en `articles/tests/` (outils, accès, couverture, liste, peupler). Même préalable que le n° 5.
18. `backend/articles/tests.py:914` : `fichiers_poses()` refait `fichiers_de_couverture()` (`:257`).
19. `backend/articles/tests.py:784` : `LIMITE = 20000` recopie le littéral de `serializers.py:79` (de même `5001`/`5000` dans `contact/tests.py`). Correction : exporter `LONGUEUR_CONTENU_MAX` et `LONGUEUR_MESSAGE_MAX`.
20. Tests recouverts (articles et contact). À retirer : `contact/tests.py:222` (à garder : `:227`), `articles/tests.py:367` (à garder : `:481`), `:600` (à garder : `:639`). À fusionner : `:377` avec `:495`, et `:893` avec `:942`.
21. `backend/articles/models.py:23` : pas d'index pour `ORDER BY created_at DESC, id DESC`. Sans enjeu au volume d'une démo (s).
22. `backend/articles/management/commands/peupler_articles.py:74, 115` : les images sont copiées avant le `bulk_create`, et une transaction annulée laisse des fichiers orphelins.
23. `frontend/nginx.conf:92` : les couvertures, à nom aléatoire jamais réutilisé, sont servies sans `Cache-Control`. Correction : `public, max-age=31536000, immutable`.
24. `backend/contact/tests.py:80` : le test du sujet trop long passerait sur n'importe quel 400, et les 200 caractères de `title` n'ont aucun test.
25. Règles recopiées sans test qui les compare :
    - 90 jours : `contact/management/commands/purger_contacts.py:9, 13` (le `help` redit « 90 » au lieu de lire `RETENTION`) et `frontend/src/pages/Privacy.tsx:86` ;
    - formats, 5 Mo et messages de la couverture : `articles/serializers.py:9-10, 36-37` et `frontend/src/components/common/Blog/FormArticle.tsx:28-35` ; `FormArticle.test.tsx:166` essaie 6 Mo et ne garde pas la limite exacte.

#### Frontend — socle et pages de compte

26. `frontend/src/components/ui/Input/Input.tsx:13`, `FormField.tsx:16-21` : `required` ne descend jamais jusqu'au champ (ni `required` ni `aria-required`). Le commentaire de `FormContact.test.tsx:49` cite un attribut absent. Correction : `aria-required` dans `FormField`.
27. `frontend/src/pages/ForgotPassword.tsx:19-21` : seul formulaire sans règle de saisie. Un email vide part à l'API et consomme un des 3 essais par heure.
28. Bloc « nouveau mot de passe + confirmation » recopié trois fois et déjà divergent (`FormSubscribe.tsx:56-67, 167-190`, `ChangePassword.tsx:40-50, 137-162`, `ResetPassword.tsx:26-36, 100-125`) : seul `FormSubscribe` refuse le vide, et il n'a pas `autoComplete="new-password"`. #373 ne met en commun que les textes. Correction : `reglesNouveauMotDePasse` et un composant `common/Compte/ChampsNouveauMotDePasse.tsx`.
29. `autoComplete` absent de la connexion et de l'inscription (`FormLogin.tsx:77-99`, `FormSubscribe.tsx:154-190`).
30. Message de succès réécrit dans quatre écrans (`FormSubscribe:123`, `FormContact:107`, `ChangePassword:118`, `ForgotPassword:41`, ce dernier divergent), avec le commentaire « Toujours monté » en cinq copies. Correction : `ui/Alert/SuccessAlert.tsx`, jumeau d'`ErrorAlert`.
31. Règles de mot de passe du front sans test : `isLongEnoughPassword` n'est testée nulle part, la complexité n'a qu'un cas. Correction : `lib/validationRules.test.ts` (avec le n° 13).
32. Code mort : `setConfirmation(null)` dans `send` (`FormSubscribe.tsx:94`, `FormContact.tsx:85`, `ChangePassword.tsx:75`).
33. Code mort dans `FormField` : `variant`, `FieldVariant`, `hasSuccess`, `.form-input.success` (`index.css:127-131`) et `--shadow-focus-success` (`index.css:40`). `index.css.test.ts` ne le voit pas, le mot `success` restant dans `FormField.tsx:61`. Aussi `minRows = 3` jamais pris, et mal nommé.
34. Mise en page recopiée : le cadre `w-full max-w-* my-8 border border-line p-6 rounded-lg` revient 8 fois, `container-custom mt-32` en tête de 13 pages, et le bloc « réservée aux membres » deux fois (`ChangePassword.tsx:104-114`, `DeleteAccount.tsx:52-62`). Correction : marge portée par `MainLayout`, `layouts/PageFormulaire.tsx`, `common/Compte/ReserveAuxMembres.tsx`. Fait aussi passer `FormSubscribe`, `FormContact` et `ChangePassword` sous 120 lignes, avec les n° 28 et 30.
35. Liens texte : la classe `text-accent hover:underline focus-ring-primary rounded` revient 14 fois dans 8 fichiers, et `FormLogin.tsx:124-129` et `FormSubscribe.tsx:224-229` réécrivent `LIEN_INSCRIPTION` et `LIEN_CONNEXION`. Correction : `ui/Link/TextLink.tsx` et les `LIEN_*`.
36. Statut d'erreur lu par conversion de type à six endroits (`api.ts:60`, `ResetPassword.tsx:67`, `FormArticle.tsx:100`, `ArticleDetails.tsx:70, 104`, `Blog.tsx:49`) alors que `isApiError` existe, mais privé (`apiErrors.ts:19`). Correction : exporter `statutDe(err)`.
37. `frontend/src/hooks/useIsAuthenticated.ts:21` : `logout` (réseau + jetons) n'est pas un hook et ne porte pas le nom du fichier. Correction : `lib/session.ts`.
38. `frontend/src/hooks/useTheme.ts:9-17` : l'effet écrit le thème dès le montage, ce qui fige la préférence système à la première visite. Correction : n'écrire que depuis `toggleTheme`.
39. `frontend/src/main.tsx:3` et `App.tsx:4` : `index.css` importé deux fois.
40. `frontend/src/hooks/useForm.ts:52-56` : un refus des règles ne déplace pas le focus et n'est pas annoncé. Effet sur un lecteur d'écran (s). Correction : focus sur le premier `[aria-invalid="true"]`.
41. `w-1/2` sans préfixe : sur mobile, la colonne garde la moitié de l'écran (`pages/Contact.tsx:11`, `About.tsx:12, 18`, `HeroBanner.tsx:25`). Correction : `w-full md:w-1/2`. Rendu (s).
42. Tests recouverts (front, socle). À retirer : dans `api.test`, « le pose sur /auth/password-change/ » (à garder : `ChangePassword.test`) et « le pose sur /auth/account/ » (à garder : `DeleteAccount.test`) ; « affiche mot pour mot le refus d'un quota épuisé » de `ForgotPassword.test` (à garder : `FormContact.test`) ; dans `useForm.test`, « donne au 401 le libellé… » (à garder : `FormLogin.test`).
43. `frontend/src/pages/ResetPassword.test.tsx:56-57` refait à la main `requeteEnvoyee()` de `test/reseau.ts`.

#### Frontend — blog, navigation, vitrine

44. Classes jamais définies : `underline-accent` (`HeroBanner.tsx:20`), `embla` (`Slider.tsx:50`).
45. `frontend/src/index.css:112` : `.form-input:hover` remet la bordure déjà posée, la règle ne fait rien.
46. `frontend/src/index.css:244` : `.focus-ring-primary:focus` redouble `*:focus-visible` (`:76`) et s'affiche en plus au clic.
47. `frontend/src/index.css:264` : le commentaire sur `@theme` est posé sur `.marquee-mask` au lieu de `@keyframes marquee-scroll`.
48. `frontend/src/components/common/Footer.tsx:23` : commentaire périmé, qui renvoie à `App.tsx` au lieu de `ROUTES`.
49. Code mort : `href?` de `LogoBanner` (branche `<a>` des lignes 37-46) ; branches `external` et `#` et prop `className` de `TextCtaLink` ; `className` de `FeatureBlock` ; taille `sm` de `Logo` ; `sm:text-4xl` et `sm:text-5xl` qui redisent la base dans `SectionTitle.tsx:15-16` ; `play()` redondant dans `Slider.tsx:37`.
50. `frontend/src/components/ui/Logo/LogoBanner.tsx` porte les marques de l'accueil : sa place est `common/Home/` (un composant qui ne sert qu'un domaine va dans `common/`).
51. Restes du gabarit Vite : l'icône d'onglet `public/vite.svg` (`index.html:5`), `"name": "projet_1"` (`package.json:2`), `ecmaVersion: 2020` (`eslint.config.js:19`).
52. `frontend/src/components/common/Footer.tsx:94` : « Weeb, Inc. All rights reserved. » en anglais sur un site en français.
53. Fichiers longs : `Footer.tsx` (208 lignes, dont ~75 d'icônes → `SocialLinks.tsx`), `ArticleDetails.tsx` (228, `contenu()` des lignes 114 à 215 → `ActionsDeLAuteur`), `FormArticle.tsx` (247 → `ChampCouverture`).
54. `Footer.tsx:13` : `FooterLink` a la forme exacte de `NavItem`.
55. Boutons écrits hors de `buttonClasses()` : `Slider.tsx:90, 100` (chaîne recopiée), le ✕ de `Modal.tsx:49`, et `ThemeToggle.tsx:22`. Correction : une taille `icon` et une forme ronde dans `buttonClasses`.
56. `HeroTitle.tsx` et `SectionTitle.tsx` : même structure, deux API d'alignement (`center` contre `align`).
57. `Privacy.tsx` et `Terms.tsx` : même gabarit et même date recopiée. Correction : une `PageLegale` dont les sections sont des données.
58. Doublons autour des articles : le lien « Retour aux articles » (`ArticleDetails.tsx:36-44, 120-128`), la signature « Par … le … » (`ArticleCard.tsx:26-27`, `ArticleDetails.tsx:142-143`), et deux phrases pour le même 404 (`ARTICLE_DEJA_SUPPRIME`, `ARTICLE_SUPPRIME`).
59. Textes `alt` des images recopiés entre `Slider.tsx`, `About.tsx:15` et `Home.tsx:34, 51`.
60. `frontend/src/types/article.ts:12-20` : `ArticleListItem` recopie cinq champs d'`Article`. Correction : `Pick<Article, …>`.
61. Doublons dans les tests : `reponseRefusee` (`Blog.test:55`, `ArticleDetails.test:46`), le bouchon de `showModal` écrit deux fois de deux façons, `ROUTES_DE_L_APP` recopié (`NavBar.test:10`, `Footer.test:13`).
62. Test recouvert : `Blog.test.tsx:244` (à garder : `:252`).
63. `frontend/src/pages/Blog/Blog.tsx:32-57` : pas de garde sur l'ordre des réponses. Après une publication, la page 1 se recharge sans `isLoading`, et une page N arrivée ensuite s'ajoute à la liste neuve. Supposé : lu, non reproduit. Distinct de l'entrée « Voir plus peut en sauter un » d'`AMELIORATIONS.md`.
64. `frontend/src/components/ui/Modal/Modal.tsx:49-51` : le ✕ appelle `onClose` directement. Il ferme ainsi la confirmation de suppression que `ArticleDetails.tsx:188` verrouille, et appelle `onClose` deux fois.
65. `frontend/src/components/common/Home/Slider.tsx:17` : défilement automatique sans pause et sans `prefers-reduced-motion` (WCAG 2.2.2).
66. `ArticleCard.tsx:27`, `ArticleDetails.tsx:143` : `toLocaleDateString()` sans locale.
67. Chemins importants sans test : publication depuis `/blog` (fermeture de la modale, rechargement), menu mobile (`inert`, `aria-expanded`), lien de la carte vers le détail.
68. `frontend/src/index.css.test.ts` ne vérifie pas que chaque `--color-*` du `@theme` est redéfinie sous `.dark`, piège que cite le README.
69. `HeroBanner.test.tsx`, « ne promet plus de newsletter » : il passerait sur n'importe quel composant.
70. Chemins écrits en dur sans garde contre `ROUTES` : `Blog.tsx:84`, `Home.tsx:30, 46`, `NotFound.tsx:25`, `Privacy.tsx:99, 107, 115`, `Terms.tsx:92, 99`, `ArticleDetails.tsx:37, 121`.
71. `frontend/README.md:98-102` omet `.marquee-group` (`index.css:278`).

#### Conteneurs, CI, déploiement, documentation

72. `frontend/.gitignore:1-24` : gabarit Vite qui recopie la racine, avec des lignes mortes. La ligne 11 redit un motif déjà couvert par `.gitignore:41`.
73. `README.md` (464 lignes) : le § « Déployer » en prend 41 %, et il n'a pas de table des matières. Correction : `docs/deploiement.md`.
74. `frontend/Dockerfile:44` : `nginx:1.27-alpine`, branche close (s : cycle de vie non vérifié en ligne).
75. `frontend/nginx.conf:48, 63, 72, 84, 94` : quatre `add_header` répétés dans cinq blocs, et `csp.test.ts` ne garde que la CSP. Correction : un `securite.conf` inclus, que le test lit.
76. `tsconfig.app.json`, `tsconfig.node.json`, `tsconfig.e2e.json` : 13 options identiques. Correction : `tsconfig.base.json` lu par `extends`.
77. Tableau des routes, prérequis et installation recopiés entre `README.md:360-373` et `docs/rapport-technique.md:268-281`.
78. `compose.prod.yaml:161-162` : le volume `media_data`, seule copie des images, n'a aucune sauvegarde ; #374 ne prévoit que `pg_dump`. À joindre à #374.
79. `scripts/deployer-vps.sh` ne purge aucune image : chaque SHA en laisse deux sur le VPS (s).
80. `tests.yml:150, 154` : le job e2e reconstruit les images sans cache de couches et retélécharge Chromium à chaque passage.
81. `README.md:332` : la clé de déploiement entre dans `authorized_keys` sans restriction. Correction : `restrict,command="…/deployer-vps.sh $SSH_ORIGINAL_COMMAND"` (s).
82. `frontend/.dockerignore` n'exclut ni `test-results/`, ni `playwright-report/`, ni `e2e/` : une trace locale, qui contient un mot de passe, entre dans l'image `dev`.
83. Aucune image de production ne démarre en CI : un `nginx.conf` invalide ou un entrypoint cassé n'apparaît qu'au déploiement (lié à M5).
84. `.env.prod.example:2` et `README.md:169-170` : une ligne retirée hérite du défaut du code, pas de « la valeur Mailpit du `.env` » (les lignes mail y sont commentées). Par ailleurs, `.env.example:5` dit `DJANGO_SECRET_KEY` « une par environnement », mais `.env.prod.example` n'a pas la ligne.
85. Documentation contre code : `docs/rapport-technique.md:239` tait la publication sur GHCR et le déploiement SSH ; `docs/rapport-technique.md:34-45` enchaîne `runserver` puis `cd ../frontend` dans un même bloc.
86. Versions recopiées sans garde : Node 22 (`frontend/Dockerfile:3`, `tests.yml:95, 141`) contre `@types/node ^24` (`package.json:30`) ; Python 3.13 partout, contre « 3.12+ » dans `README.md:15` et `rapport-technique.md:13` ; `postgres:17-alpine` écrit trois fois. Correction : `.nvmrc` et `.python-version` lus par la CI, `@types/node ^22`, « 3.13 » dans la documentation.

## 4. Ce qui a été regardé et tient

- **Structure** : un seul `fetch` (`lib/api.ts`), jetons touchés par `lib/tokens.ts` seul. Zéro `any`, `console.log` ou `dangerouslySetInnerHTML`. `ui/` n'importe ni l'API ni le routeur, hors l'exception assumée de `TextCtaLink`. Docstrings françaises d'une ligne, environnement lu par les helpers `env_*`.
- **Permissions** : chaque vue publique déclare `AllowAny` ou `IsAuthenticatedOrReadOnly` ; `ROUTES_AUTH_PROTEGEES` correspond aux deux vues d'`accounts` qui exigent un compte ; l'auteur est injecté dans `perform_create`.
- **Données** : `select_related`, `annotate` de l'extrait et `defer("content")` gardés par des tests ; liste et détail alignés sur leurs serializers ; migrations sûres sur une base remplie ; verrous `select_for_update` cohérents.
- **Sécurité** : réponses de réinitialisation neutres (#68) ; révocation JWT à trois pièces, chacune testée ; auteur rendu par `public_name` ; CSP par empreinte gardée par un test ; permissions minimales des workflows ; SHA validé dans le script de déploiement.
- **Cache** : cache gha par image, pip et npm en CI ; `no-cache` sur `index.html` et `immutable` sur `/assets/` ; abonnement aux jetons nettoyé ; image réencodée une seule fois, à l'envoi.
- **Tests** : réseau coupé à `fetch`, jamais à `apiFetch` ; imports Vitest explicites et `afterEach(cleanup)` partout où un rendu a lieu ; courses réelles en `TransactionTestCase` ; matrice d'accès lue sur le routage réel.
- **Règles jumelles** : 8 scopes de quota identiques dans les vues, `base.py`, le README et `.env.example` ; variables lues par le code présentes dans leur `.example` ; ports et `VITE_API_URL` concordants ; 5 Mo contre `client_max_body_size 6m` cohérents.
- **Règles écrites du projet contre le code** : chaque nom, réglage, section du README et étape de CI cités existe au commit, avec la valeur dite.

## 5. Ce que la contre-vérification a retiré ou fusionné

- Retiré (1) : les deux parcours Playwright que la relecture « conteneurs et CI » jugeait recouverts par `FormLogin.test` (`e2e/connexion.spec.ts:30, 38`). Le parcours traverse la vraie pile, le test Vitest coupe le réseau : ce n'est pas le même scénario.
- Fusionné (11 doublons entre relectures) :
  - la règle des 10 caractères (articles, blog et socle), dans R1 ;
  - `id` séquentiel de l'inscription et du contact (n° 10) ;
  - aides de test recopiées (n° 6) ;
  - 90 jours, et taille et formats de couverture (n° 25) ;
  - variante `success` morte (n° 33) ;
  - cadre et marge de page (n° 34) ;
  - classe de lien (n° 35) ;
  - `w-1/2` (n° 41) ;
  - restes du gabarit Vite (n° 51) ;
  - `.marquee-group` absent du README (n° 71).
- Regradé : la règle des 10 caractères, 🟡 dans la relecture « articles », 🔴 dans la relecture « blog », est retenue 🔴 au titre de la règle écrite.
- Déjà connu : aucun constat ne redit une ligne d'`AMELIORATIONS.md` ni une issue ouverte. Les constats voisins sont rattachés à leur issue : n° 28 et #373 (textes seulement), n° 8 et #371 (autre course), n° 78 et #374 (`pg_dump` seulement), M11 et l'entrée « palette ».
