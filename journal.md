# Journal de bord — projet Weeb

Une entrée par lot de `correction.md`, écrite **à sa clôture** et non reconstituée après coup.

Ce journal ne raconte pas ce qui a été fait : les issues, les pull requests et les rapports
de revue le font déjà, datés et vérifiables par un tiers. Il porte ce qu'ils ne captent pas —
le chiffre mesuré avant, l'option écartée et son motif, l'écart entre ce qui était prévu et
ce qui s'est passé.

## Format d'une entrée

```markdown
## Lot <n> — <titre>

Clos le <AAAA-MM-JJ> · Epic #<numéro> (ou Issue #<numéro>, à défaut d'epic) · Alimente : <bloc RNCP>

**Constat mesuré** — le chiffre ou la sortie de commande qui a motivé le lot, pas son résumé.

**Décision et justification** — ce qui a été retenu, ce qui a été écarté, et pourquoi.

**Ce qui a surpris** — l'écart entre le prévu et le constaté. La partie la plus utile :
aucun diff ne la redit.

**Preuve de la correction** — la commande rejouée et sa sortie, après.
```

---

## Lot 0 — Débloquer l'environnement de travail

Clos le 2026-09-04 · Issue #58 · Alimente : —

**Constat mesuré** — `npm audit` depuis `frontend/` : `15 vulnerabilities (1 low, 2 moderate,
12 high)`, sur 15 paquets. Treize relèvent de l'outillage et n'exposent que le poste de
travail. Les deux derniers partent dans le bundle servi par `weeb-frontend:prod` :
`react-router` 7.12.0, qui porte à lui seul treize avis — redirection ouverte via URL relative
au protocole, XSS stockée, CSRF, dénis de service par appariement de routes — et
`react-router-dom` 7.12.0, vulnérable par simple dépendance sur le premier.

**Décision et justification** — `npm audit fix` sans `--force`. Les correctifs tiennent tous
dans les bornes `^` déjà déclarées : `package.json` n'a pas bougé, seul le verrou est réécrit,
et la revue se limite à un diff de versions. `--force` a été écarté — il aurait imposé des
montées majeures non demandées par le ticket. Épingler les versions l'a été aussi : le projet
assume ses bornes `^`, les figer déplacerait le problème au prochain avis.

**Ce qui a surpris** — deux fois, et dans les deux cas c'est l'outil qui ment, pas le code.

`npm audit` sort en **code 0 quand l'audit lui-même échoue**. L'endpoint d'avis du registre
répondait en deux minutes ce jour-là ; trois tentatives ont fini en `503`, et la commande a
malgré tout rendu la main sur un succès apparent. Une CI qui se fierait à son code de retour
passerait au vert sans avoir rien vérifié.

Le volume anonyme sur `/app/node_modules` du conteneur de développement **n'isolait plus
rien** : un fichier témoin écrit sur la machine ressortait à l'intérieur, et Vite servait donc
le `node_modules` de l'hôte au lieu de celui de l'image. Le conteneur datait de la veille.
Sans `--renew-anon-volumes`, la vérification de `react-router` aurait porté sur des paquets
dont l'origine était indéterminée. Le comportement documenté dans le README est le bon ; c'est
un conteneur survivant qui avait dérivé.

**Preuve de la correction** — `npm audit` : `found 0 vulnerabilities`. `npm run lint` sans
erreur ; `npm run build` produit `dist/` en 2,2 s. `rm -rf node_modules && npm ci` réinstalle
201 paquets sans toucher au verrou, et le build repasse — l'avertissement `allowScripts` sur
`esbuild@0.27.2` n'y fait pas obstacle. `docker build --target prod` sort une image de 74,3 Mo
et les trois services de `compose.dev.yaml` sont `healthy`. La garde `VITE_API_URL` de
`vite.config.ts` interrompt toujours un build de production quand la variable manque.
Navigation vérifiée par un clic réel piloté en CDP : depuis `/blog`, le clic sur une carte
mène à `/articles/2`, qui affiche le bon titre **sans rechargement de page** — donc bien par
le routeur client, celui-là même qui a été mis à jour.

---

## Lot 1 — Sécurité de l'API

Clos le 2026-09-07 · Epic #65, **laissée ouverte jusqu'au 2026-09-25** · Alimente : Bloc 1 — sécurité

**Constat mesuré** — `PasswordResetRequestView` rendait `{"uid": …, "token": …}` dans le corps
d'une réponse `200`, sur un endpoint `AllowAny`. Connaître une adresse email suffisait donc à
prendre le compte : un `POST` public, un lien reconstitué à la main, un mot de passe choisi. La
même vue répondait `404 "Aucun compte associé à cet email."` quand l'adresse était inconnue —
un test d'existence gratuit, illimité, en une requête. Trois voisins de la même famille :
`CustomUserAdmin` héritait de `admin.ModelAdmin`, donc affichait `password` en champ texte et
enregistrait **tel quel** ce qu'on y tapait ; `REST_FRAMEWORK` n'avait aucun
`DEFAULT_THROTTLE_CLASSES`, donc `/api/auth/login/` acceptait un nombre infini de tentatives ;
`SIMPLE_JWT` ne posait que deux durées de vie, sans rotation ni liste noire, un jeton d'accès
vivant une heure sans que rien ne puisse le révoquer.

**Décision et justification** — le lien de réinitialisation part par email et la réponse devient
neutre : même corps pour un compte actif, inactif ou inconnu, et la panne SMTP est avalée, ne
survenant que pour un compte qui existe. Les mots de passe passent par un
`validate_password_strength` appelé depuis `validate()` et non depuis un `validate_<champ>`,
qui imbriquerait la clé du champ deux fois — d'où le nom de champ passé en argument. Un
cinquième validateur réplique la regex du front, les deux devant accepter exactement les mêmes
mots de passe. Pour le débit, `ScopedRateThrottle` a été préféré à `AnonRateThrottle` : il ne
compte que les vues qui déclarent un scope, ce qui laisse la lecture des articles libre sans
avoir à l'exempter. `LoginView` n'existe que pour porter le sien, `throttle_scope` étant un
attribut de vue et celle de simplejwt étant importée telle quelle.

Deux choses écartées, et c'est ce qui distingue ce lot d'une clôture complète. Redis pour le
compteur de débit : `LocMemCache` laisse chacun des trois workers Gunicorn compter le sien, donc
un quota de 5 peut en laisser passer 15 — assumé, le but étant de rendre l'abus lent, pas
impossible. Et l'énumération à l'**inscription**, que l'`UniqueValidator` du champ `email`
produit toujours : la corriger suppose d'accepter l'inscription en silence puis d'avertir par
email, soit le parcours entier à refaire. Elle reste à l'epic #65, qui ne se ferme donc pas avec
le lot.

**Ce qui a surpris** — quatre fois, et trois fois c'est un réglage qui promet ce qu'il ne tient
pas.

`AUTH_PASSWORD_VALIDATORS` ne s'applique **pas** aux serializers DRF. Les quatre validateurs
étaient configurés depuis le début du projet, et `12345678` passait quand même à l'inscription :
ils ne valent que pour les formulaires de Django. Rien, dans les settings, ne le laisse voir —
c'est le genre de faille qu'on ne trouve pas en relisant le fichier qui devrait la contenir.

`config/settings/test.py` doit éteindre les **taux**, jamais les classes. DRF fige
`APIView.throttle_classes` à l'import : une classe retirée ne se réarme plus, là où un taux se
réarme scope par scope à l'intérieur d'un test. Neutraliser la classe est pourtant le geste
qui vient d'abord : c'est celui qui rend la suite inapte à vérifier le quota qu'elle installe.

Le `401` de simplejwt reste en **anglais** malgré `LANGUAGE_CODE = 'fr-fr'`. Le paquet n'est pas
dans `INSTALLED_APPS` — seul son `token_blacklist` y est, et sans catalogue de traduction — donc
son `django.mo` n'est jamais chargé. DRF, lui, traduit : le `429` sort en français dans la même
réponse. C'est ce qui a forcé un libellé maison côté front, à l'issue #79.

La suite de tests affiche à chaque exécution un `InsecureKeyLengthWarning: The HMAC key is 23
bytes long`. Il vient de `SECRET_KEY = 'cle-de-test-non-secrete'`, longue de 23 caractères, pas
de la production, dont la clé en fait 50. L'avertissement est donc faux là où il se lit, et
personne ne le verra là où il compterait.

**Preuve de la correction** — `DJANGO_SETTINGS_MODULE=config.settings.test python manage.py test` :
`Ran 25 tests in 15.444s`, `OK`. Rejoué contre la pile de développement, API réelle :
`POST /api/auth/password-reset/` rend `{"detail": "Si un compte existe pour cet email, un lien de
réinitialisation vient d'être envoyé."}` — corps identique au caractère près pour une adresse
inscrite et pour une inconnue, comparé par égalité de JSON. La sixième connexion d'une même
minute rend `429` avec `{"detail": "Requête ralentie. Disponible à nouveau dans 60 secondes."}`.
`POST /api/auth/register/` avec `12345678` rend `400` et les trois griefs du validateur. Le
hachage depuis l'admin, lui, n'a pas de trace côté API : c'est
`test_un_compte_cree_depuis_l_admin_peut_se_connecter` qui le tient, en créant un compte par le
formulaire de l'admin puis en demandant un jeton avec le mot de passe saisi.

---

## Lot 2 — Tests automatisés

Clos le 2026-09-08 · Epic #83 · Alimente : Bloc 1 — qualité

**Constat mesuré** — au 6 septembre, `backend/articles/tests.py` et `backend/contact/tests.py`
ne contenaient **aucun** `def test_`. La propriété d'un article et l'`AllowAny` de l'endpoint
public de contact — deux pièces dont les garanties se répartissent sur trois fichiers chacune —
n'étaient donc vérifiées par rien. `accounts` en avait 25, écrits pendant le lot 1 comme verrous
de ses propres corrections. Côté front, `frontend/package.json` n'avait ni script `test` ni le
moindre fichier de test, et aucun workflow ne lançait quoi que ce soit : `docker-images.yml`
construisait deux images, c'est tout.

**Décision et justification** — quatre arbitrages.

Les tests backend tournent sur un **PostgreSQL réel**, jamais sur SQLite, retiré du projet à
l'issue #49 : une requête qui passe en test passe en ligne. Le prix est une suite qui exige une
base joignable, y compris en intégration continue.

Vitest est réglé **dans `vite.config.ts`** et non dans un `vitest.config.ts` séparé : la garde
`VITE_API_URL` et les réglages du serveur restent lus d'une seule source. Avec `globals: false`,
chaque fichier importe `describe`, `it` et `expect`, ce qui dispense `tsconfig.app.json` et
`eslint.config.js` de connaître ces noms. Conséquence assumée, faute d'un `setupFiles` : les
matchers de `jest-dom` et le `cleanup` entre les cas s'écrivent dans chaque fichier de test.

Playwright est un **second lanceur**, qui ne partage rien avec Vitest, et **sans bloc
`webServer`** : la pile vient de `compose.dev.yaml`. Un Vite relancé sans base ni API derrière
ferait passer un parcours qui ne prouve plus rien.

Playwright reste **hors de l'intégration continue** : il lui faudrait la pile Compose debout, un
compte actif en base et 660 Mo de navigateur. Un workflow unique a été écarté aussi : deux
fichiers donnent deux journaux, et `docker-images.yml` n'avait pas à bouger pour ça.

**Ce qui a surpris** — quatre fois, et trois fois c'est un outil qui vérifie autre chose que ce
qu'on croit.

`jsdom` n'applique **aucune feuille de style**. La règle `.form-label-required::after` ajoute
« * » aux libellés obligatoires, et un vrai navigateur verse ce contenu généré dans le nom
accessible : les champs se cherchent donc par une **part** de leur libellé, jamais par son texte
exact. Une recherche exacte passe sous Vitest et tombe sous Playwright — exactement l'écart que
le parcours en navigateur existe pour attraper.

`npm test` échoue **avant le premier cas** quand `VITE_API_URL` manque : `lib/api.ts` lève à
l'import, et deux des trois fichiers l'importent. Sur le poste, `frontend/.env` masque
entièrement le problème ; il n'apparaît que sur une machine vierge, c'est-à-dire précisément là
où la CI l'a trouvé. Le job front pose donc la variable alors même qu'il ne construisait, au
départ, aucun bundle.

Le quota de connexion posé au lot 1 **borne la suite qui le vérifie** : cinq connexions par
minute, deux consommées par parcours, d'où `retries: 0` — une reprise recevrait un 429, et le
journal montrerait un quota là où il y avait un vrai défaut.

Enfin, la raison d'abord écrite pour justifier deux workflows était fausse sur ses deux points :
des jobs réunis dans un même fichier partent en parallèle eux aussi, et le cache buildx est clé
par le contexte de build, jamais par le fichier qui déclare le job. C'est `revue-avant-push` qui
l'a relevé, sur un texte qui paraissait solide parce qu'il était plausible.

**Preuve de la correction** — `DJANGO_SETTINGS_MODULE=config.settings.test python manage.py test` :
`Ran 53 tests`, `OK` — 29 pour `accounts`, 12 pour `articles`, 12 pour `contact`. `npm test` :
`3 passed`, `33 passed`. `npm run lint` et `npm run build` verts. En intégration continue,
exécution `34240762774` sur le commit exact de la PR #102 : job `backend` vert, job `frontend`
vert sur ses trois étapes.

Les rouges ont été éprouvés autant que les verts, sur deux pull requests jetables ouvertes puis
refermées. Une assertion cassée de chaque côté rend les deux jobs rouges, chacun nommant son
test (`34238183958`) ; un style volontairement refusé laisse tourner les deux étapes suivantes
(`34240590478`) — la suite Vitest verte, le build rouge sur la même variable inutilisée, que
`tsc` refuse comme ESLint. Un `test.only` oublié est refusé par `forbidOnly` dès que `CI` est
posée, et ignoré sans elle.

---

## Lot 3 — Qualité et performance de l'API

Clos le 2026-09-09 · Epic #105 · Alimente : Bloc 1 — optimisation

**Constat mesuré** — trois défauts chiffrables et un reste de scaffold. `GET /api/articles/`
exécutait **31 requêtes pour 30 articles** contre 4 avec la jointure : le serializer rend
l'auteur par son `__str__`, qui lit son email, et la liste allait le chercher une fois par
ligne. `POST /api/auth/register/` écrivait **deux fois** — un `INSERT` par `create_user()`,
puis un `UPDATE` posant `is_active = False` — laissant entre les deux une ligne valide en base.
`backend/contact/models.py` n'avait **aucun champ de date** : les messages étaient intriables et
impurgeables. Et `contact/apps.py:4` nommait sa classe `ContactesConfig` depuis le `startapp`
d'origine.

**Décision et justification** — trois arbitrages.

Le N+1 se **prouve par mesure, jamais par un compte écrit en dur**. Les deux tests mesurent la
liste à 3 articles, puis exigent le même nombre à 30 : c'est leur égalité qui fait la preuve. Un
`assertNumQueries(4)` littéral aurait menti dès qu'une requête de session ou un filtre d'admin
se serait ajouté ailleurs.

L'écriture unique du compte se garde par les **verbes SQL**, pas par l'état final. Une assertion
sur `is_active` ne distingue pas une écriture de deux : le test capture les requêtes du `POST` et
exige un `INSERT` et aucun `UPDATE` sur la table du compte, en écartant par `\b` les tables
dérivées dont le nom contient le sien.

`created_at` reprend `Article` — `auto_now_add` et `Meta.ordering` — plutôt qu'une convention
neuve. La migration donne aux lignes déjà en base la date du jour où elle passe, avec
`preserve_default=False` : le défaut ne survit pas à un champ `auto_now_add`, et devait donc être
transitoire.

**Ce qui a surpris** — trois fois, et deux fois c'est le plan qui se trompait, pas le code.

La **liste de l'admin partait en N+1 elle aussi**, ce que le plan ne prévoyait pas : 36 requêtes
pour 30 articles, ramenées à 9. La première explication écrite était fausse — `ChangeList`
n'applique `select_related()` de lui-même que si `list_select_related` **manque** ; dès qu'elle
porte un tuple non vide, c'est elle qui décide. La revue l'a relevée sur un texte qui paraissait
solide parce qu'il était plausible.

L'**écart annoncé par la tâche 3.4 n'existait pas**. Le plan présentait `default_auto_field`
comme une divergence avec les migrations. Contrôle fait : sous Django 6.0.6,
`global_settings.DEFAULT_AUTO_FIELD` vaut déjà `django.db.models.BigAutoField`, et les trois
migrations initiales posent bien un `BigAutoField`. La déclaration n'explicite qu'un défaut, et
`makemigrations --check` le confirme en ne produisant rien. Une tâche entière du lot était une
mise en forme, pas une correction — et il valait mieux le vérifier que le supposer.

`read_only_fields` sur `created_at` s'est révélé **redondant** : `auto_now_add` suffit déjà à ce
que DRF refuse une date envoyée par le client. La ligne reste, parce qu'elle dit l'intention à un
lecteur qui ne connaît pas ce détail de DRF, mais elle ne protège rien à elle seule.

**Preuve de la correction** — `DJANGO_SETTINGS_MODULE=config.settings.test python manage.py test` :
`Ran 59 tests`, `OK` — 53 avant le lot, 30 pour `accounts`, 14 pour `articles`, 15 pour `contact`.
`python manage.py check` : « System check identified no issues (0 silenced). »
`python manage.py makemigrations --check --dry-run` : « No changes detected ».

Les rouges ont été éprouvés autant que les verts : retirer le `select_related` de la vue fait
passer la liste de l'API de 4 à 31 requêtes, vider le `list_select_related` de l'admin la fait
passer de 9 à 36, et retirer le `Meta.ordering` de `Contact` fait tomber le cas du tri — qui crée
ses trois messages dans le désordre pour ne pas retomber par hasard sur l'ordre des identifiants.

---

## Lot 4 — Socle des formulaires front

Clos le 2026-09-19 · Epic #116 · Alimente : Bloc 1 — qualité

**Constat mesuré** — six formulaires — `FormContact`, `FormLogin`, `FormSubscribe`,
`FormArticle`, `ForgotPassword`, `ResetPassword`, 999 lignes en tout — recopiaient le même
socle : `handleChange` écrit **6 fois**, `type FormErrors` **4 fois**, le squelette de
`validateForm` **4 fois**, l'expression d'adresse email **3 fois**. Deux défauts vivaient dans
cette copie. Dans `FormContact` et `FormSubscribe`, le libellé « Nom » coiffait le champ
`first_name` et « Prénom » le champ `last_name`, messages de validation compris : un visiteur
rangeait son nom dans le prénom du modèle. Et `FormSubscribe.tsx:110` renvoyait vers `/login`
dès le compte créé, que `RegisterSerializer` pose pourtant `is_active=False` — l'inscription
finissait sur un 401 que rien n'expliquait.

**Décision et justification** — quatre arbitrages.

Le hook ne porte **aucune règle de validation**. Chacun des six formulaires garde les siennes
dans une fonction pure, hors du composant, que `validate` applique. Les faire remonter aurait
réuni six jeux de contraintes sans rapport dans un fichier commun, et lié chaque formulaire aux
cinq autres. `lib/validationRules.ts` ne reçoit que ce qui sert à plus d'un appelant :
l'adresse email, partagée par trois formulaires. La regex de complexité du mot de passe reste
chez `FormSubscribe`, son seul consommateur — et doit rester alignée sur
`PasswordComplexityValidator` côté API.

`isSubmitting` **monte dans le hook** plutôt que de rester local. C'est ce qui vide la tâche 4.4
du plan : l'oubli du `setIsSubmitting(true)` qu'elle corrigeait n'a plus d'endroit où se
produire.

L'inscription **reste sur sa page** au lieu de rediriger vers `/login`. Le message ne peut pas
voyager : la page d'arrivée ne sait pas d'où l'on vient, et rien dans le front ne fait survivre
une confirmation à la navigation. Plutôt que de tirer une librairie de toasts pour un seul
message, le formulaire garde l'utilisateur sur place et annonce l'activation à venir dans une
région `role="status"`. La piste du toast reste ouverte dans `AMELIORATIONS.md`.

Aucune **migration de données** pour l'inversion nom / prénom : rien de ce qui était en base ne
venait de ces deux formulaires.

**Ce qui a surpris** — quatre fois.

**Le plan comptait quatre formulaires, il y en avait six.** `ForgotPassword` et `ResetPassword`
portaient le même `handleChange`, mais sur un état scalaire — une chaîne à la place de l'objet
de champs. Les migrer a demandé de retyper cet état en objet à **une** clé, seule forme que le
hook sache indexer.

**Deux des quatre tâches du lot étaient déjà faites** trois jours avant que l'epic ne soit
écrite : l'issue #79 avait créé `lib/apiErrors.ts` (tâche 4.2) et posé au passage le
`setIsSubmitting(true)` manquant de `FormContact` (tâche 4.4). Le plan, lui, datait du
2026-09-03, et rien ne l'en avertissait. Trois des quatre points de la tâche 4.3 se sont révélés sans objet de la
même façon : aucun `helperText` sur ces champs, aucun bloc à déplacer, et l'inversion absente
de l'admin Django comme du parcours Playwright.

**L'extraction n'a pas fait maigrir les formulaires** : 999 lignes avant, 1007 après, plus 70
pour le hook et les règles. Le gain n'est pas le volume, c'est qu'il ne reste qu'un seul
endroit où ce socle puisse être faux.

**Le doublon s'est déplacé dans les tests.** `FormSubscribe.test.tsx`, deuxième test de
composant rendu, a recopié de `FormLogin.test.tsx` la trentaine de lignes qui substituent
`globalThis.fetch` et modélisent le contrat d'`apiFetch`. Le seuil d'extraction est posé à un
troisième formulaire testé, dans `AMELIORATIONS.md`.

**Preuve de la correction** — depuis `frontend/` : `npm run lint` ne rend rien, `npm test` rend
`Test Files  5 passed (5)` et `Tests  45 passed (45)` — 33 avant le lot —, et `npm run build`
`✓ built in 3.23s`. Les quatre contrôles de l'epic #116 : `grep -rn "type FormErrors"
frontend/src` ne sort que `hooks/useForm.ts`, `grep -rn "const handleChange" frontend/src`
aucune ligne, `grep -rnF 's@' frontend/src` la seule ligne de `lib/validationRules.ts`, et les
six formulaires importent le hook. Le parcours Playwright a été rejoué à la livraison de #117
et de #118, pile `compose.dev.yaml` levée ; il ne couvre pas l'inscription, et n'a donc pas été
relancé après #119.

---

## Lot 5 — Authentification côté front

Clos le 2026-09-22 · Epic #128 · Alimente : Bloc 1 — sécurité

**Constat mesuré** — le front ne savait pas qui était connecté. Les jetons tenaient en trois
lignes : `FormLogin.tsx:78-79` écrivait `access` et `refresh` dans `localStorage`, `api.ts:13`
relisait `access`. Le jeton de rafraîchissement n'était relu **nulle part** hors d'un test,
`git grep -i logout -- frontend/src` ne rendait **rien**, et `/blog` proposait « Crée un
articles » à tout visiteur. Le jeton d'accès valant 15 minutes, la session mourait au quart
d'heure sans un mot. Et un jeton mort resté dans `localStorage` faisait répondre `401` aux
lectures publiques, `/blog` en tête : DRF authentifie avant d'appliquer les permissions.

**Décision et justification** — quatre arbitrages.

**Un module et un hook, pas de contexte React.** `lib/tokens.ts` est seul à toucher aux jetons,
et `useIsAuthenticated` s'y abonne par `useSyncExternalStore`. L'état est lu dès le premier
rendu, sans effet, et une écriture faite hors de React — par `apiFetch`, quand un
renouvellement échoue — prévient les composants sans qu'aucun ne soit remonté. `App.tsx` n'a
pas été touché. Le témoin est le jeton de **rafraîchissement**, celui d'accès expirant toutes
les 15 minutes. Les clés `access` et `refresh` sont restées telles quelles : les renommer
aurait déconnecté toutes les sessions ouvertes au déploiement, et quatre fichiers de test les
gardent en dur pour que ce renommage fasse tomber la suite.

**Seul un `401` dit qu'un jeton est mort.** `apiFetch` renouvelle sur un `401` reçu avec un
jeton, puis rejoue la requête une fois. Un renouvellement refusé efface les deux jetons et
rejoue sans jeton — c'est ce qui rend `/blog` au visiteur porteur d'un jeton périmé. Une panne,
réseau ou `5xx`, garde les jetons : les effacer déconnecterait à chaque coupure. Les `401`
simultanés partagent un seul renouvellement, la rotation de l'issue #72 refusant un second
appel fait avec le même jeton. Les routes `/auth/` n'y entrent jamais, ce qui ferme la boucle.

**La déconnexion ne lève jamais.** `logout()` envoie le jeton à `logout/`, puis efface les deux
dans un `finally`, que l'API réponde ou non : une erreur remontée laisserait l'interface
connectée, sans autre moyen d'en sortir.

**Au visiteur, un lien à la place du bouton.** Sur `/blog`, « Se connecter pour publier »
remplace le bouton de création au lieu de le faire disparaître. Il a ouvert une entrée dans
`AMELIORATIONS.md` : une fois connecté, `FormLogin` ramène à `/`, et non à `/blog`.

**Ce qui a surpris** — quatre fois.

**Le lot devait laisser `backend/` intact, il a touché sept fichiers.** L'epic l'annonçait
noir sur blanc. Mais `login/refresh/` répondait `500` pour un compte supprimé : simplejwt
laissait passer l'erreur, et le front, qui tient une panne pour passagère, aurait gardé des
jetons morts jusqu'à l'échéance du refresh. `LoginRefreshView` la ramène à `401`. Les refus de
simplejwt sortaient aussi en anglais : l'app manquait à `INSTALLED_APPS`, son catalogue n'était
donc pas chargé, et les libellés qu'il marque fuzzy n'y sont pas compilés. D'où
`backend/locale/` et un `.mo` versionné, l'image n'ayant pas `gettext`.

**Le plan était en retard sur le code.** Il donnait au jeton d'accès 60 minutes, que le lot 1
avait déjà ramenées à 15, et prévoyait un `hooks/useAuth.ts` devenu un module et un hook.

**Un défaut d'accessibilité attendait sous le menu mobile.** Replié, il n'était caché que par
sa hauteur et son opacité : ses liens restaient atteignables au clavier, et « Se déconnecter »
l'aurait été aussi, activable sans être vu. `inert` le retire de la navigation au clavier tant
qu'il est fermé. Le parcours Playwright, lui, avait `127.0.0.1:5173` en dur, alors que ce port
était pris sur la machine par un autre projet : il lit désormais `FRONTEND_PORT_DEV`.

**Une demande est restée en route.** Le prompt de 5.4 voulait aussi qu'une liste vide et un
échec de chargement s'affichent sur `/blog`. L'issue #132 l'a renvoyé au lot 6, qui réécrivait
ce chargement pour la pagination — et #111, qui a livré cette pagination le même jour, ne l'a
pas repris. Le lot 6 en hérite.

**Preuve de la correction** — rejouée à l'état du merge de #136 (`5911157`), dernier du lot,
dans un worktree jetable. Depuis `frontend/` : `npm run lint` ne rend rien, `npm test` rend
`Test Files  7 passed (7)` et `Tests  67 passed (67)` — 45 avant le lot. Depuis `backend/` :
`Ran 64 tests`, `OK` — 59 avant. `grep -rn 'localStorage\.' frontend/src --exclude='*.test.*'`
ne sort que `lib/tokens.ts` et `hooks/useTheme.ts`, premier critère de l'epic #128. Le parcours
Playwright — connexion, mot de passe faux, déconnexion puis refus de l'ancien refresh en `401` —
a tourné à la livraison de #133, #134 et #135 ; il n'a pas été rejoué à la clôture, faute
d'identifiants de test sur la machine.

---

## Lot 6 — Pagination bout en bout

Clos le 2026-09-23 · Epic #138 · Alimente : Bloc 1 — optimisation

**Constat mesuré** — `GET /api/articles/` rendait **toute la table** : ni
`DEFAULT_PAGINATION_CLASS` ni `PAGE_SIZE` dans `REST_FRAMEWORK`, et aucune vue n'en posait.
L'issue #106 avait borné le **nombre de requêtes** de cette liste à une seule, jamais son
volume. Côté front, `Card.tsx:25` téléchargeait le texte entier de chaque article pour en
afficher cent caractères — `{article.content.slice(0, 100)}...` — et `Blog.tsx:18` typait la
réponse `apiFetch<Article[]>`, ligne que la pagination casserait. `healthcheck.py:17`
interrogeait `/api/articles/`. Rien ne permettait de voir tout cela à l'écran : la base de
développement contenait **deux** articles sur la machine où le lot a été préparé, et le dépôt
n'avait aucun moyen de la peupler — ni fixture, ni commande, ni migration de données.

Le seul poids réellement mesuré l'a été **après** la pagination, à la livraison de l'extrait :
une page de 12 articles de démonstration passe de **~10 100 à 3 206 octets**, et de 7 702 à
1 200 caractères de texte transporté. Le volume d'avant le lot n'a jamais été chiffré.

**Décision et justification** — sept arbitrages.

**Pages de 12, et `PageNumberPagination`.** Douze remplit sans trou la grille du blog, qu'elle
ait deux ou trois colonnes. La `CursorPagination` a été écartée : elle reprend après le dernier
article vu, mais ne donne pas le `count` que l'issue exigeait. Son défaut est assumé et
consigné dans `AMELIORATIONS.md` — un article supprimé entre deux chargements est sauté par
« Voir plus ». Le décalage inverse, une publication, est absorbé par un `Set` d'ids.

**L'ordre a dû être départagé.** `Meta.ordering` passe de `["-created_at"]` à
`["-created_at", "-id"]`, migration `0002` sans table touchée : deux articles publiés dans la
même seconde laissaient la base les ordonner à son gré, et une liste paginée peut alors montrer
l'un sur deux pages et l'autre jamais.

**`Page<T>` reste local à `Blog.tsx`.** Le prompt de 6.1 le conditionnait à un second lecteur ;
un seul endpoint est paginé. Le type générique attendra le deuxième.

**L'extrait est taillé par la base**, `Left("content", 100)` posé par `annotate()`, avec le
`defer("content")` qui va avec : le texte entier ne quitte plus PostgreSQL. Le tronquer en
Python l'aurait fait voyager pour le jeter. Les trois pièces — annotation, `defer`, champ
déclaré à la main dans le serializer — n'ont de sens qu'ensemble. La longueur de 100 est reprise
telle quelle du `slice(0, 100)` qu'affichait déjà la carte : **aucune autre valeur n'a été
discutée**, ni dans l'issue ni dans la PR.

**Deux types côté front, et non un type affaibli.** `ArticleListItem` à côté d'`Article`,
plutôt qu'un `Omit<Article, "content">` ou des champs rendus optionnels : la liste et le détail
ne rendent pas le même objet, et un `Article` complet promettrait un `content` absent.

**La sonde a quitté l'API.** Une route dédiée `health/`, vue Django nue et non DRF — le défaut
`IsAuthenticated` la fermerait, et ni le jeton ni les quotas n'ont de sens pour une sonde qui
s'appelle elle-même —, hors du préfixe `api/` que seul le nginx du serveur relaie. Son
`SELECT 1` coûte le même prix quel que soit le nombre d'articles. Effet de bord recherché : la
santé du conteneur ne dépend plus de la lecture publique du blog, qu'on pouvait fermer et
rendre ainsi tous les conteneurs malades.

**Le peuplement refuse de tourner en production.** 30 articles engendrés par 10 sujets × 3
angles, `bulk_create` dans une transaction, auteur de démonstration inactif et sans mot de
passe utilisable, et un `CommandError` avant toute écriture dès que `DEBUG` est faux — c'est
`production.py`, qui fige `DEBUG=False`, qui ferme la commande à la base de production.

**Ce qui a surpris** — six fois.

**La fréquence de la sonde était fausse d'un facteur six.** Le plan et le prompt de 6.2
disaient « toutes les 30 secondes (HEALTHCHECK du Dockerfile) ». C'est vrai de
`backend/Dockerfile:88`, mais les **deux** fichiers Compose surchargent l'`interval` à 5 s. Les
piles réelles payaient donc le `COUNT(*)` six fois plus souvent que le plan ne le croyait.

**6.2 devait ne toucher qu'un fichier, elle en a créé deux.** Le plan annonçait
« **Fichiers** : `backend/healthcheck.py` ». La livraison a créé `config/views.py` et
`config/tests.py` : `backend/` passe de trois à quatre fichiers de tests, et
`manage.py test config` devient une cible qui n'existait pas. La piste que le plan avait
préparée — un `?page_size=1` sur l'API — a été abandonnée avant même l'écriture du ticket : la
poser aurait exigé un `page_size_query_param`, qui laisse tout client choisir sa taille de page
et se borne alors par `max_page_size`.

**Une demande de 5.4 a fait deux sauts, et le lot 6 l'a d'abord aggravée.** L'affichage d'une
liste vide et d'un échec de chargement, renvoyé du lot 5 au lot 6 par #132, n'a pas été repris
par #111 — qui a en plus posé le `console.error` du 404 de première page que #140 a dû retirer
le lendemain.

**Deux défauts ne sont apparus qu'une fois le test écrit.** #140 a découvert après coup qu'un
message d'échec survivait à la disparition du bouton qui l'avait provoqué — « un échec
précédent inviterait à réessayer un bouton disparu » — et que le passage de la liste à `null`
cassait le cas d'une page suivante sur liste non chargée. #141, de son côté, a resserré son
propre test : vérifier l'`excerpt` et l'absence de `content` ne suffisait pas, un `fields`
raccourci aurait fait afficher « Par undefined le Invalid Date » sans qu'aucun test ne tombe.
D'où l'assertion sur le **jeu de champs complet**.

**Un champ a disparu que personne n'avait listé.** `updated_at` ne sort plus de la liste. Ni
l'issue ni le plan ne le mentionnaient : seul `content` était visé. Il a fallu un commit dédié
pour le dire au README.

**Le lot n'a rien ajouté à `AMELIORATIONS.md`** — le premier dans ce cas. La seule entrée de sa
matière avait été posée par #111, hors lot. Et l'epic #138 est restée **ouverte** alors que ses
quatre sous-issues étaient closes une à une : le piège du `Closes #N` qui ne ferme pas au merge
dans `preprod`, cette fois au niveau de l'epic.

**Preuve de la correction** — rejouée sur `preprod` au merge de #146 (`5df53ff`), dernier du
lot. Depuis `backend/` : `Ran 75 tests`, `OK` — 64 avant le lot —, et `manage.py test config`
est une cible neuve, 3 cas. Depuis `frontend/` : `npm run lint` ne rend rien, `npm test` rend
`Test Files  7 passed (7)` et `Tests  79 passed (79)` — 67 avant le lot, **aucun fichier de
test créé**, tout est passé par `Blog.test.tsx`, de 7 à 14 cas —, et `npm run build`
`✓ built in 2.57s`. À la livraison de #142, les deux piles montées avec `--build` : `backend`
`healthy` en développement comme en production, `/health/` à `200` (et `301` sans
`X-Forwarded-Proto`, comportement attendu), sonde exécutée dans les deux conteneurs en code 0.
`grep -n "api/articles" backend/healthcheck.py` ne rend aucune ligne. Le parcours Playwright
n'a pas été rejoué : il ne couvre pas le blog.

---

## Lot 7 — Navigation, liens et pages manquantes

Clos le 2026-09-25 · Epic #147 · Alimente : Bloc 1 — qualité

**Constat mesuré** — quatre défauts visibles à l'écran, aucun couvert par un test. Le pied de
page portait **16 liens en `<a href>`, dont 14 vers des routes qu'`App.tsx` ne déclarait pas** :
le seul endroit du dépôt où un lien interne rechargeait encore la page entière, pour arriver sur
`NotFound`. « Nous rejoindre » menait à `/contact` en mobile et à `/subscribe` en desktop,
l'inscription étant donc inatteignable depuis un téléphone. `/terms` et `/privacy`, cités par le
formulaire d'inscription, n'existaient pas. Et `ArticleDetails.tsx` restait figé sur
« Chargement… » à la moindre erreur, son `.catch(console.error)` laissant l'état à `null`. Filet
de départ : `npm test` rendait **7 fichiers, 79 cas**, aucun sur la navigation.

**Décision et justification** — quatre alternatives étaient ouvertes, toutes tranchées vers le
moins de code :

- les 14 destinations mortes du pied de page ont été **retirées**, non comblées par des pages
  « bientôt disponible » : une page vide est un lien mort qui a l'air vivant ;
- `/terms` et `/privacy` ont au contraire été **créées** plutôt que retirées du formulaire — un
  site qui collecte des données ne peut pas ne pas les annoncer ;
- la factorisation des liens d'action, cause de fond de la divergence mobile/desktop, a été
  **écartée vers le lot 8** : la traiter au passage aurait mêlé un refactoring à quatre
  corrections. Elle y est désormais inscrite, en 8.4 ;
- `AbortController` a été **écarté** pour la condition de course du détail d'article : il lève
  une `DOMException` qu'`isApiError` ne reconnaît pas, et `toFormErrors` l'aurait traduite par un
  message hors-ligne. Un drapeau dans le `cleanup` fait le même travail sans mentir sur la cause.

**Ce qui a surpris** — six fois, et jamais là où le plan regardait.

**Deux pages statiques ont fait sortir une faille de sécurité.** #149 ne demandait que d'écrire
des conditions d'utilisation et une politique de confidentialité sur le gabarit d'`About.tsx`.
Confrontées au code, **neuf affirmations écrites de bonne foi** se sont révélées fausses : le
site collecte aussi le prénom, le nom, le sujet du message et le titre de l'article ; le compte
naît inactif et un administrateur l'ouvre ; et surtout **l'adresse électronique de l'auteur est
publiée sous chaque article**, `CustomUser.__str__` rendant l'email que `StringRelatedField` sert
à tout visiteur. Les textes le disent désormais plutôt que de promettre une confidentialité que
le code ne tient pas. L'issue **#153** est née 28 secondes après la clôture de #149 — hors de ce
lot, dans l'epic sécurité, et **toujours ouverte** : les deux pages livrées portent aujourd'hui
l'aveu écrit d'un défaut non corrigé.

**Le lot a fabriqué le défaut qu'il a ensuite corrigé.** Tant que le pied de page pointait vers
14 routes mortes, il ne pouvait pas contredire l'en-tête. Remis sur les vraies routes par #150,
il proposait « Connexion » et « Inscription » à un membre connecté à qui l'en-tête offrait
« Se déconnecter ». #155 a été ouverte **une minute après le merge de #154**.

**Et le correctif de #155 a cassé le parcours Playwright.** Aligner le libellé du pied de page
sur celui du menu a donné **deux** correspondances à « Se connecter », et Playwright s'arrête sur
une résolution ambiguë au lieu d'en choisir une — mesuré au navigateur, deux avant, une après. Il
a fallu nommer les **deux** `nav` de la page là où l'issue n'en demandait qu'une. Parti corriger
la navigation, le lot a fini par la nommer.

**Masquer une entrée de menu a failli fermer le seul chemin de changement de mot de passe.**
Retirer toute la colonne COMPTE au membre connecté paraissait cohérent — jusqu'à ce que la revue
de la PR #158 rappelle qu'`App.tsx` n'a pas de page de profil et `accounts/urls.py` pas de route
de changement : `/forgot-password` est le seul recours, et le masquer obligeait à se déconnecter
pour changer son mot de passe. La colonne est restée, réduite à cette entrée. L'issue #159 ouvre
le vrai sujet.

**Un test a fait reparaître le défaut qu'il venait de couvrir.** #151 corrigeait la page figée sur
« Chargement… » ; le test écrit ensuite a montré qu'un refus arrivé après avoir quitté l'article
la figeait de nouveau, par un autre chemin. Dans le même lot, la revue de #150 a relevé qu'un
**garde-fou de test ne pouvait pas échouer** — et celle de #158, qu'un second ancrait sa garde
sur `/blog`, la seule destination qui n'avait jamais divergé.

**Le plan pointait des lignes qui n'existaient plus.** 7.1 citait `MobileMenu.tsx:66` et
`NavBar.tsx:85`, le code en était à `:86` et `:110` ; 7.3 citait `FormSubscribe.tsx:182` et
`:189`, le code en était à `:213` et `:220`. Les lots 4 et 5 avaient déplacé ces lignes entre la
rédaction du plan et sa mise en œuvre : le constat restait juste, l'adresse non.

**Preuve de la correction** — rejouée sur `preprod` au merge de #158 (`d06efe6`), dernier du lot.
Depuis `frontend/` : `npm run lint` ne rend rien, `npm test` rend `Test Files  10 passed (10)` et
`Tests  99 passed (99)` — **7 fichiers et 79 cas avant le lot**, soit +3 fichiers et +20 cas, tous
dans des fichiers neufs —, et `npm run build` `✓ built in 2.84s`. Le diff du lot pèse
`1020 insertions(+), 67 deletions(-)` pour **5 fichiers créés sous `frontend/src/` : 2 pages et
3 tests**, soit 566 lignes de test pour 226 lignes de page. Le backend n'a pas été touché. Le
parcours Playwright n'a pas été rejoué faute de pile montée : la seule ligne que le lot y change,
la résolution du lien de connexion, a été mesurée dans un Chromium réel.

---

## Lot 8 — Dédoublonnage de la couche UI

Clos le 2026-09-29 · Epic #161 · Alimente : Bloc 1 — qualité

**Constat mesuré** — quatre redites, aucune visible à l'écran, aucune couverte par un test qui
en supprime la cause. `cx()` — `classes.filter(Boolean).join(" ")` — était écrite **à l'identique
quatre fois**, dans
`MainButton.tsx`, `Input.tsx`, `Textarea.tsx` et `LinkTitle.tsx` ; `CLAUDE.md` n'en annonçait que
trois. **Sept autres sites, dans six fichiers**, l'évitaient par un `[...].join(" ")` posé sur
place. `Input.tsx` (**108 lignes**) et `Textarea.tsx` (**113**) étaient identiques à environ 90 % —
mêmes props, même `useId`, même calcul de `hasError`, même logique `aria-invalid` /
`aria-describedby`, même rendu des messages ; seuls le tag, la classe `form-textarea` et `minRows`
différaient — et portaient encore le `forwardRef` de React 18, inutile en React 19. Enfin **cinq
couples libellé/destination** étaient recopiés entre `NavBar.tsx`, `MobileMenu.tsx` et
`Footer.tsx`, redite qui avait déjà coûté deux défauts livrés, #148 et #155, gardés depuis par
deux tests qui n'en supprimaient pas la cause. Filet de départ : `npm test` rendait **10 fichiers,
99 cas** — les mêmes à la fin du lot, refactoring pur oblige.

**Décision et justification** — quatre arbitrages, tous tranchés vers le moins de code à tenir :

- `cx()` va dans `lib/` et non dans `ui/` : elle ne dépend ni de React, ni du routeur, ni d'un
  type métier. Sa docstring la réservait d'abord aux composants de `ui/`, ses quatre seuls
  appelants ; #166 l'a **élargie**, la laisser aurait invité le prochain composant de `common/`
  à réécrire le `join(" ")` que le lot venait de retirer ;
- la fusion d'`Input` et de `Textarea` passe par un habillage `FormField` qui **ne rend pas le
  champ** : il le confie à une fonction `children` à qui il passe `id`, `className`,
  `aria-invalid` et `aria-describedby`. Écartés sur le critère de lisibilité : le **composant
  polymorphe à prop `as`**, qui déplace la difficulté dans les types sans rien simplifier à la
  lecture, et le **champ englobant**, qui obligeait à relayer toutes les props natives des deux
  tags ;
- `forwardRef` est retiré, mais **le support de `ref` est conservé**, en prop ordinaire. Aucun
  consommateur n'en passe — les seuls `ref=` du projet sont ceux du slider et du `dialog` du
  blog —, mais fermer le focus programmatique sur un champ de formulaire coûte plus cher que la
  ligne de type qui le garde ouvert ;
- seuls les **cinq** couples servis des deux côtés sont partagés. « Accueil », « Mot de passe
  oublié » et les deux pages légales restent écrits dans le pied de page, leur unique servant ;
  les deux liens croisés des formulaires n'entrent pas dans le compte, ce sont des appels à
  l'action et non de la navigation.

**Ce qui a surpris** — cinq fois, et la première met en cause la façon même d'écrire un critère.

**Un critère d'acceptation formulé comme un `grep` ne garantit que ce que le `grep` voit.**
L'epic exigeait que `grep -rn '\.join(" ")' frontend/src/` ne rende plus que `lib/cx.ts` et les
deux assemblages de phrases d'`apiErrors.ts`. Le critère est passé au vert à la clôture de #166 —
et **trois sites assemblaient toujours leurs classes à la main**, par gabarit de chaîne, hors
d'atteinte de ce motif. #172 a été ouverte et close le même jour, **seize minutes l'une après
l'autre**. Le lot prévu en cinq tâches a été livré en six issues.

**Le dédoublonnage a corrigé un défaut de rendu que personne ne cherchait.** Cinq sites
poussaient une chaîne vide dans leur assemblage — `className ?? ""` pour trois d'entre eux
(#166), une branche de ternaire vide dans un gabarit pour les deux autres (#172) : l'assemblage
y laissait **un espace surnuméraire dans l'attribut `class`**, quand aucune classe n'était
passée pour les premiers, quand le lien de navigation n'était pas actif pour les seconds. `cx()`
le filtre. Invisible à l'écran, jamais signalé, retiré au passage.

**Le front a grossi.** `frontend/src` pesait **6 731 lignes** avant le lot, **6 765** après, pour
trois fichiers de plus. Fusionner deux composants « identiques à 90 % » n'a rendu que **24
lignes** : 108 + 113 avant, 40 + 45 + 112 après. Ce lot n'a pas raccourci le code ; il a réduit
le nombre d'endroits où corriger la même chose — de quatre à un pour `cx()`, de deux à un pour
l'habillage des champs, de trois à un pour les cinq couples de navigation. C'est le seul gain, et
il ne se lit dans aucun compteur de lignes.

**Deux preuves ont été faites, puis effacées.** Le critère interdisait tout diff sur les tests. La
transmission de la `ref` et l'égalité des classes rendues sur les sept sites ont donc été prouvées
par des **tests jetables** — celui de la `ref` validé par mutation, `ref={ref}` retiré du JSX le
fait tomber — puis supprimés. Rien dans le dépôt ne garde ces deux mesures : cette entrée les
remplace.

**Le plan a périmé pendant sa propre exécution.** La tâche 8.2 citait les lignes de `forwardRef`
que sa fusion a fait disparaître : 8.3 a dû être réalignée avant d'être traitée. #166 annonçait
quatre sites poussant `className ?? ""`, il n'y en avait que trois — `MainTitle` n'a pas de prop
`className`. Et le README, remis à jour par #170, manquait `cx.ts` depuis #162 : trois issues ont
passé devant une arborescence incomplète sans la voir.

**Preuve de la correction** — rejouée sur `preprod` au merge de #173 (`4a15e19`), dernier du lot.
Depuis `frontend/` : `npm run lint` ne rend rien, `npm test` rend `Test Files  10 passed (10)` et
`Tests  99 passed (99)` — **les mêmes qu'à la clôture du lot 7**, aucun test ajouté ni modifié —,
et `npm run build` `✓ built in 2.67s`. Le diff du lot pèse `309 insertions(+), 275 deletions(-)`
sur **16 fichiers de `frontend/src`, dont 3 créés** : `lib/cx.ts`, `lib/navigation.ts` et
`ui/Input/FormField.tsx`. Le backend n'a pas été touché, et `git diff --stat 0b48ef7..HEAD --
'*.test.*'` est vide. Les quatre `grep` de l'epic, enfin : une seule définition de `cx`, plus
aucun `forwardRef`, `.join(" ")` réduit à trois lignes, et aucune des cinq destinations écrite en
dur dans les trois fichiers de navigation.

## Lot 9 — Code mort et conventions

Clos le 2026-10-02 · Epic #174 · Alimente : Bloc 1 — qualité

**Constat mesuré** — rien de ce qui suit ne cassait le build ni les tests, d'où sa durée de vie.
`index.css` comptait **837 lignes**, dont neuf classes posées par aucune source ; le plan en
annonçait 793, chiffre déjà périmé à son écriture. `src/data/articles.json` n'était plus importé,
`coverImg` était typé sur les deux formes d'article sans qu'aucun serializer ne le rende, et
`index.html` chargeait un `/src/style.css` absent — un 404 à chaque chargement en
développement : **102 lignes** mortes en tout. Les boutons s'habillaient de deux façons, le
composant `Button` et trois classes `.btn-*` portées par neuf liens et boutons écrits à la main.
**47 lignes de JSDoc** restaient en anglais, et un `{/* Placeholder */}` annonçait comme à
écrire le formulaire posé juste en dessous. À l'écran : un paragraphe d'« À propos » répété trois
fois, un carrousel de trois slides sur une seule image, une phrase coupée, et quatre appels à
l'action de l'accueil qui ne menaient nulle part. Filet de départ : `npm test` rendait **10
fichiers, 99 cas**.

**Décision et justification** — toujours vers le retrait plutôt que l'implémentation, sauf là où
le visiteur perdait une fonction :

- `coverImg` est **retiré**, pas implémenté : une image de couverture suppose un champ, une
  migration et un stockage, c'est une fonctionnalité et non un nettoyage ;
- le style des boutons a une source unique, `buttonClasses()`, que le composant et les liens
  appellent. Elle vit **à côté** de `MainButton.tsx`, pas dedans comme le ticket le demandait :
  `eslint-plugin-react-refresh` refuse qu'un fichier de composant exporte autre chose ;
- « Découvrir les articles » devient un `<Link>` et non un `useNavigate`, qui casserait le clic
  milieu. « S'abonner à la newsletter » est **supprimé** : aucun abonnement n'existe côté API ;
- `TextCtaLink` importe le routeur depuis `ui/`, seul écart assumé au partage `ui/`/`common/` :
  il rechargeait tout le bundle sur un chemin interne ;
- les survols inertes passent en classes arbitraires doublées de leur forme `dark:`. La
  directive `@utility` a été écartée, pour garder une seule façon d'écrire une couleur à variante ;
- `.section` est supprimée plutôt qu'adoptée : ses espacements ne sont ceux d'aucune section
  en place, l'adopter changeait le rendu.

**Ce qui a surpris** — le lot prévu en **quatre tâches** a été livré en **dix-huit issues** :
huit sous-issues de l'epic, puis dix hors d'elle. Une seule cause, trois fois de suite.

**Un inventaire fourni par le ticket s'est révélé incomplet à chaque fois qu'on l'a rejoué.**
La purge des neuf classes (#176) en a laissé trois sans lecteur (#183). Elle a aussi mis au jour
six survols que Tailwind v4 ne génère jamais (#184) : une variante posée sur une classe écrite à la
main ne produit rien, et rien ne le signale. Les bandeaux anglais d'`index.css` avaient échappé à
#179, qui ne lisait que le TypeScript (#187). Enfin **vingt-deux variables de `@theme`** n'avaient
aucun lecteur (#199) : Tailwind ne les émet pas, donc elles ne pèsent rien dans le CSS construit,
et aucun outil ne pouvait les voir. Une seule était émise, parce que le README la citait —
Tailwind balaie aussi les `.md`. C'est ce qui a fait écrire #196, un test qui refuse une classe
sans lecteur : la leçon ne valait que si elle cessait de dépendre de la vigilance.

**Vérifier un correctif au navigateur a trouvé les défauts suivants.** Six des dix issues hors
epic sont nées ainsi, sur la seule page d'accueil :
- deux slides de tailles différentes (#189) ;
- deux noms pour une même image (#190) ;
- cinq logos menant à `#` (#192) ;
- un survol imperceptible en thème clair, à 0,014 d'écart de couleur pour un seuil de 0,02 (#193) ;
- chaque marque annoncée quatre fois par un lecteur d'écran (#204) ;
- un `main` dans un `main` (#206).

Aucun n'était visible à la lecture du code.

**Le lot a raccourci le front, contrairement au lot 8.** Le diff du lot pèse **644 insertions
pour 765 suppressions** sur 34 fichiers, et `index.css` passe de **837 à 466 lignes**, alors que
trois fichiers de test se sont ajoutés.

**Preuve de la correction** — rejouée sur `preprod` à `4610a22`, qui contient aussi #159, hors
lot. Depuis `frontend/` :
- `npm run lint` ne rend rien ;
- `npm test` rend `Test Files  14 passed (14)` et `Tests  123 passed (123)`, dont un fichier et
  cinq cas apportés par #159 ;
- `npm run build` rend `✓ built in 2.95s`.

`git diff --stat d60cfa5 b5e1e06 -- backend` est vide : le lot n'a pas touché au back. Plus
aucune occurrence de `coverImg`, `articles.json` ni `btn-primary|secondary|ghost` dans `src/` et
`index.html`, et `index.html` ne référence plus que deux fichiers existants : `/vite.svg` et
`/src/main.tsx`.

## Lot 10 — Finitions issues de la revue du 2026-10-01

Clos le 2026-10-03 · Epic #212 · Alimente : Bloc 1 — sécurité et qualité

**Constat mesuré** — la revue complète de `preprod` au merge de #195 n'avait trouvé **aucun
défaut bloquant** : lint, tests, build et `npm audit` au vert. Elle a relevé six défauts réels,
tous invisibles à ces contrôles.
- Côté API : une réinitialisation de mot de passe laissait vivre jusqu'à un jour les sessions
  déjà ouvertes, la confirmation de réinitialisation était la seule vue publique d'écriture
  sans quota, et ni les mots de passe, ni les articles, ni les messages de contact n'avaient de
  longueur maximale.
- Côté front : un article de plusieurs paragraphes s'affichait d'un seul bloc, chaque extrait
  finissait par « ... », même entier, et la navigation portait une variante `hash` que plus
  aucun lien n'empruntait.
- Deux défauts d'affichage, repérés au lot 9, s'y sont ajoutés. À 375 px, l'accueil s'étalait
  sur **748 px** de large (#189). Le texte violet du thème clair tombait à **4,1:1** sur blanc,
  sous les 4,5:1 du niveau AA (#193).

Filet de départ, à `bddb2a6` : **84 tests back**, **123 tests front**.

**Décision et justification** — la correction la plus étroite qui tienne, et une seule source
pour chaque règle :

- la révocation des sessions passe par `set_password_and_revoke`, **partagée** avec
  `PasswordChangeView`, qui révoquait déjà de son côté. Le mot de passe et la liste noire sont
  écrits dans une seule transaction ;
- la confirmation de réinitialisation a son **propre** scope, `password_reset_confirm`, pour que
  la demande et la confirmation ne s'épuisent pas l'une l'autre ;
- les longueurs maximales vivent dans les **serializers**, pas dans les modèles : un `TextField`
  n'a pas de longueur en base, et rien n'est à migrer. La connexion passe pour cela par
  `LoginSerializer` ;
- un `<p>` par paragraphe plutôt que `whitespace-pre-line` seul, qui rétablissait l'aspect mais
  laissait un lecteur d'écran annoncer un bloc unique ;
- les points de suspension tiennent à `excerpt_truncated`, **calculé par l'API**. Comparer la
  longueur côté front aurait recopié `LONGUEUR_EXTRAIT` dans un second fichier, et pris pour
  coupé un article d'exactement 100 caractères ;
- la variante `hash` est **retirée** et non réutilisée : aucune ancre de défilement n'est
  prévue ;
- le survol sombre garde la couleur qu'il affichait, et non celle de la maquette, qui
  l'aurait fait tomber de 4,5:1 à 3,5:1 sur le fond sombre.

**Ce qui a surpris** — contrairement au lot 9, celui-ci a été livré **sans issue hors
epic** : les deux ajouts, #219 et #220, figuraient dans l'epic dès le cadrage. Trois constats,
tous en dehors du code changé.

**Une couleur hors de la gamme sRGB ment sans rien casser.** Le violet du thème clair était écrit
en `oklch`, sous un commentaire `#9333EA`. L'écran ne pouvait pas afficher cette valeur et la
ramenait à `#B73BFF`, plus clair. Ni le build, ni le lint, ni le typage ne le voient. Même la
valeur proposée par l'issue manquait sa cible d'une unité : `oklch(0.558 0.252 302)` donne
`rgb(146, 52, 234)`, et il a fallu quatre décimales pour retomber sur la maquette. Deux autres
couleurs du thème sombre ont le même défaut, consigné dans `AMELIORATIONS.md`.

**La revue a trouvé des commentaires faux à côté du diff, pas dedans.** Celle de #214 a vu que
`base.py` dit les quotas « comptés par IP », ce qui est faux pour un membre connecté. Celle de
#220 a vu les deux couleurs sombres ci-dessus. Les deux sont renvoyées à
`AMELIORATIONS.md` : aucune ne venait de la branche revue.

**Seule la mesure au navigateur prouvait les deux défauts d'affichage.** Pour le débordement,
jsdom ne calcule aucune mise en page. Pour le violet, `getComputedStyle` rend la valeur `oklch`
telle quelle : il a fallu lire le pixel affiché.

**Le lot a surtout touché le back.** Le diff pèse **484 insertions pour 200 suppressions** sur
25 fichiers. Dans `backend/` : 9 fichiers, 288 insertions pour 30 suppressions, dont 227
insertions dans les trois `tests.py`. Dans `frontend/src` : 12 fichiers, 114 insertions pour
103 suppressions.

**Preuve de la correction** — rejouée sur `preprod` à `1cb5c14`.
- Back, depuis le conteneur : `DJANGO_SETTINGS_MODULE=config.settings.test python manage.py
  test` rend `Ran 96 tests` puis `OK`, soit **12 de plus** qu'au départ.
- Front, depuis `frontend/` : `npm run lint` ne rend rien.
- `npm test` rend `Test Files  14 passed (14)` et `Tests  126 passed (126)`, soit **3 de plus**.
- `npm run build` rend `✓ built in 2.46s`.

Au navigateur, sur la pile de développement :
- à 375 px, l'accueil fait 375 px de large, mesuré à la livraison de #219 ;
- en thème clair, le lien actif du menu mobile s'affiche en `rgb(147, 51, 234)`, à 5,4:1 sur
  blanc et 4,9:1 sur le fond secondaire.

## Lot 11 — Couper ce qui pousse à documenter

Clos le 2026-10-03 · Sans epic ni issue · Alimente : Bloc 1 + 2 — documentation

**Constat mesuré** — depuis le 2026-09-01, **156 commits `docs` pour 34 `feat`**. Les consignes
de travail, hors dépôt, pèsent **39 999 octets** pour un budget de 40 000. Le grep de ces
consignes a relevé **sept incitations dans cinq fichiers**, toutes chargées de faire écrire à
chaque ticket : nuances et arbitrages envoyés au README ou à `AMELIORATIONS.md`, mise à jour
section par section à chaque ticket, passe de budget à chaque clôture de lot, README retouché
à chaque route ou variable.

**Décision et justification** — une seule règle, posée en tête des consignes, dans les règles
communes de `correction.md` et dans la procédure de ticket : commenter seulement ce que le code
ne peut pas dire ; README et consignes seulement pour un changement de stack, de commande ou de
structure. Un arbitrage reste dans la discussion.

- **Gardé** : retirer une mention qu'un ticket rend fausse. Sans cela, les consignes
  décriraient de travers les pièges que le lot 12 corrige, jusqu'à la purge du lot 13.
- **Gardé** : `AMELIORATIONS.md` comme destination d'un défaut hors périmètre. C'est une
  liste de travail, pas de la documentation.
- **Retiré** : le budget de 40 Ko, que le lot 13 remplace par un seuil mesuré au pré-push.

**Ce qui a surpris** — **la règle de sobriété était elle-même une incitation.** Le plafond de
trois lignes par commentaire ne supprimait rien : il déplaçait. « Le détail part au README »,
« rien ne se perd, le README accueille le détail ». La revue avant push recopiait la consigne,
et la tâche 13.1 du plan aussi. Le plafond coupe désormais, sans rien déplacer.

Second écart : la ligne de la règle ne tenait pas dans le budget. Pour la poser, il a fallu
retirer trois mentions purement historiques.

**Preuve de la correction** — rejouée sur `preprod` à `4e91e93`.
- Le grep des formules d'incitation (« part au README », « accueille le détail », « vont dans
  le code, le README ») ne rend plus rien, `correction.md` compris.
- Les consignes passent de 39 999 à **39 983 octets**, règle comprise.
- Aucun code touché : rien à rejouer côté tests.

## Lot 12 — Corriger les causes dans le code

Clos le 2026-10-04 · Epic #238 · Alimente : Bloc 1 — qualité

**Constat mesuré** — l'audit du 2026-10-03 n'avait trouvé aucune faille, mais plusieurs pièges
étaient **expliqués au lieu d'être corrigés** :
- une rotation de refresh glissée dans un changement de mot de passe faisait rendre `500` et
  annulait le nouveau mot de passe ;
- la clé de test, de 23 octets, affichait des `InsecureKeyLengthWarning` à chaque lancement ;
- chaque couleur du thème s'écrivait deux fois, en clair et en sombre ;
- cinq fichiers de composant n'exportaient pas leur nom, et deux tests lisaient `App.tsx` comme
  du texte ;
- sept formulaires recopiaient le même cycle d'envoi, d'environ 25 lignes ;
- `/reset-password` ne demandait ni confirmation ni complexité, `/blog` n'avait pas de `<h1>`, et
  un visiteur en thème clair voyait d'abord la page en sombre.

Filet de départ, à `1b8a9da` : **96 tests back**, **126 tests front**.

**Décision et justification** — retirer la cause, et avec elle l'explication qu'elle imposait.
- Côté API, un **verrou sur la ligne du compte**, pris par la rotation comme par la révocation.
  La rotation relit son jeton sous ce verrou : un décodage de plus par renouvellement, contre une
  révocation qui ne laisse plus rien passer.
- Une variable de couleur **par rôle** (seize), redéfinie sous `.dark`, avec les valeurs d'avant :
  80 captures avant/après identiques à l'octet.
- Le cas d'`index.css.test.ts` sur les variantes d'une classe écrite à la main est **gardé**,
  contre ce que prévoyait l'issue : `form-*`, `nav-link` et `footer-link` le sont toujours.
- Les routes vivent dans `routes.tsx` et non dans `App.tsx`, que `only-export-components`
  empêche d'exporter autre chose qu'un composant.
- `submit()` de `useForm` prend `unauthorized` et `translate` pour les refus propres à un
  formulaire. La connexion n'applique plus la longueur minimale, qui est une règle de création.
- Le thème initial est posé par un script en ligne d'`index.html`, que `useTheme` se contente de
  lire : la règle n'existe plus qu'une fois.

**Ce qui a surpris** — **le premier correctif de sécurité ne corrigeait que le symptôme.**
`ignore_conflicts` (#239) remplaçait le `500` par un `200`. Mais la session ouverte avec l'ancien
mot de passe survivait toujours : la rotation émettait un refresh neuf que la révocation n'avait
pas lu. Il a fallu une issue hors epic, #250. Deux mesures sur ce correctif :
- retirer le verrou mais garder la transaction ne revient pas au défaut d'origine : PostgreSQL
  détecte un **interblocage** entre les deux connexions ;
- les deux premiers tests ne couvraient qu'un ordre. Une optimisation tentante, lire la liste
  noire sur le jeton décodé hors verrou, les passait au vert. Seul un troisième test, la
  révocation d'abord, la fait tomber.

**La règle du lot 11 a tenu.** Le lot compte **10 commits `docs` sur 34**. L'audit en comptait 156
pour 34 `feat` depuis le 2026-09-01. Le Markdown y perd plus qu'il ne gagne :
**88 insertions pour 92 suppressions**.

**Un refactoring de couleurs a révélé un défaut masqué.** Le × de la modale de création portait
un `hover:text-red-800` que la règle `.dark .text-primary` écrasait en sombre. Les règles
`.dark` retirées, il devenait visible et illisible. Il passe à `hover:text-error`.

Le diff pèse **1 080 insertions pour 905 suppressions** sur 53 fichiers. `frontend/src` et
`index.html` en portent 830 pour 800, sur 45 fichiers : le lot réécrit plus qu'il n'ajoute.

**Preuve de la correction** — rejouée sur `preprod` à `5bd4d62`.
- Back, depuis le venv : `DJANGO_SETTINGS_MODULE=config.settings.test python manage.py test`
  rend `Ran 100 tests` puis `OK`, soit **4 de plus**, et aucun `InsecureKeyLengthWarning`.
- Front, depuis `frontend/` : `npm run lint` ne rend rien.
- `npm test` rend `Test Files  15 passed (15)` et `Tests  135 passed (135)`, soit **9 de plus**.
- `npm run build` rend `✓ built in 2.66s`.
- `grep -rE "var\(--color-(light|dark)-" frontend/src` et `grep -rn "App.tsx?raw" frontend/src`
  ne rendent rien. `class="dark"` a disparu d'`index.html`. Un `finally` ne reste que dans
  `Blog.tsx`, pour le chargement de la liste.

## Lot 13 — Régime : purge et contrôle

Clos le 2026-10-04 · Epic #261 · Alimente : Bloc 1 + 2 — documentation

**Constat mesuré** — depuis le 2026-09-01, 156 commits `docs` pour 34 `feat`. À l'ouverture :
- `README.md` pesait **85 091 octets** ;
- le code versionné portait **97 blocs** de commentaires de plus de trois lignes et
  **48 docstrings** sur plusieurs lignes ;
- les consignes de travail, hors dépôt, pesaient 39 682 octets pour un budget de 40 000 ;
- des comptes écrits en dur étaient déjà faux : « 72 tests » dans une skill et « 59 tests
  Django » dans le hook de pré-push, pour 100, et « six formulaires » pour sept.

Filet de départ, à `34d2b19` : **100 tests back**, **135 tests front**. Aucun ne bouge : le lot
ne touche aucun code exécutable.

**Décision et justification** :

- couper, pas déplacer : ce qui dépassait trois lignes disparaît, et le README n'en reçoit rien ;
- chaque ticket prouve qu'aucun code ne change. Côté Python, l'arbre syntaxique est identique une
  fois les docstrings écartées ; côté front, le source est identique une fois les commentaires
  retirés ;
- les hexadécimaux de la palette partent avec leurs commentaires : 23 sur 28 ne disaient pas ce
  que l'écran affiche. Le choix de fond, garder l'écran ou revenir à la maquette, reste dans
  `AMELIORATIONS.md` ;
- les consignes passent à **14 113 octets**. Elles ne gardent que les pièges qui demandent de
  lire plusieurs fichiers ; la description du contenu de chaque fichier de test en sort ;
- la mesure vit dans le seul hook de pré-push, comme arbitré le 2026-10-03 : pas de second
  endroit à tenir, ni en CI ni ailleurs.

**Ce qui a surpris** — trois constats.

**Le plan comptait trois fois trop peu.** Il annonçait 31 blocs. L'epic en a mesuré 97, en
comptant les exemples d'environnement (42 blocs à eux seuls) et tout le code au lieu des seuls
fichiers de tête.

**Raccourcir a fait trouver des commentaires faux.** Celui des quotas de `base.py` les disait
« comptés par IP », alors qu'un membre connecté l'est par compte. Deux commentaires du Dockerfile
backend se trompaient sur le calcul des workers et sur l'entrypoint. Celui de `cx()` disait qu'un
`false` sèmerait des espaces, alors que `join` écrit le mot « false ». Noyé dans un bloc de six
lignes, aucun ne se voyait.

**Les hexadécimaux retirés étaient la seule trace de la maquette.** Aucun lien ni aucune capture
n'est versionné. Qui voudra revenir à la maquette les retrouvera au parent de `48406ef`.

Le lot pèse **695 insertions pour 2 156 suppressions** sur 40 fichiers, en 23 commits, tous
`docs`. Le Markdown versionné y compte pour 342 insertions et 1 259 suppressions.

**Preuve de la correction** — rejouée sur `preprod` à `0eb258a`.
- Le hook de pré-push rend `Tout passe` : consignes à 14 113 octets, `README.md` à 26 489, aucun
  bloc de commentaire de plus de trois lignes.
- Le même hook, avec un bloc de quatre lignes ajouté à `cx.ts`, refuse le push et nomme
  `frontend/src/lib/cx.ts:6`. Le bloc retiré, il passe.
- Back : `Ran 100 tests` puis `OK`. Front : `npm run lint` ne rend rien, `npm test` rend
  `Tests  135 passed (135)`, et `npm run build` aboutit.

## Lot 14 — Documentation et clôture

Clos le 2026-10-03 · Epic #229 · Alimente : Bloc 1 + 2 — documentation

**Constat mesuré** — l'audit du 2026-10-03, lots 0 à 10 livrés dans `preprod`, relevait trois
documents en retard sur le dépôt et une branche de production figée :
- `README.md` : **huit écarts**, dont une règle de branche contraire au flux du projet, partant
  de `main` au lieu de `origin/preprod`, et une image `dev` annoncée à ~540 Mo qui en pèse ~650 ;
- `frontend/README.md` : environ **la moitié des sections** périmées. L'exemple de formulaire
  s'écrivait encore avec des `useState` et un `fetch`, et le fichier renvoyait à un
  `RAPPORT_TECHNIQUE.md` inexistant ;
- `AMELIORATIONS.md` : **treize entrées** déjà livrées, toujours dans la liste ;
- `main` : **238 commits** de retard sur `preprod`, sans remontée depuis la PR #127 du
  2026-09-21. Il y en avait 256 à la remontée.

Filet de départ, à `5718aee` : **96 tests back**, **126 tests front**. Aucun ne bouge : le lot
ne touche aucun code.

**Décision et justification** :

- le plan prévoyait un ticket unique, mais le lot est parti en **epic + 4** : une sous-issue par
  document, chacune vérifiable seule, plus une pour la remontée ;
- la remontée (#233) **ne suit pas le parcours d'un ticket** : la PR #237 part de `preprod`
  elle-même, sans branche d'issue. Elle est fusionnée par un commit de fusion, comme #124 et
  #127, et `preprod` est conservée ;
- la revue finale porte sur tout l'écart `origin/main...origin/preprod`, soit 87 fichiers. Ses
  deux points à corriger étaient **déjà sur `main`** : ils vont dans `AMELIORATIONS.md`, pas
  dans des issues ouvertes avant la PR ;
- les mentions de l'outillage dans `correction.md` et dans trois messages de commit partent
  **telles quelles**. `main` en portait déjà, et les retirer des messages aurait obligé à
  réécrire l'historique de `preprod`, puis à le pousser en force ;
- l'instance d'`Autoplay` recréée à chaque rendu n'est pas consignée : elle n'a aucun effet
  visible.

**Ce qui a surpris** — quatre constats.

**Le lot a changé de numéro le jour de sa livraison.** Il a été ouvert comme lot 11. Le même
matin, l'audit a inséré trois lots avant lui, et il est devenu le lot 14. Il est donc livré
**avant** les lots 11 à 13 dont il dépend désormais. La fin du lot 13, qui réécrira le README et
les consignes hors dépôt, appellera un second contrôle des écarts, puis une nouvelle remontée dans `main`.

**L'entrée sur les couleurs sous-estimait le défaut.** Au lot 10, `AMELIORATIONS.md` notait
deux couleurs dont l'affichage ne suivait pas le commentaire, et en rendait la gamme sRGB
responsable. La revue finale a recalculé toute la palette. **23 des 28** couleurs annotées
s'écartent de leur commentaire, et 5 seulement sont hors gamme. Les autres ne sont tout
simplement pas la conversion de la couleur citée.

**`Closes #233` a fermé l'issue tout seul.** C'est une première pour ce dépôt : la PR visait
`main`, la branche par défaut. Aucune fermeture à la main n'a été nécessaire, et l'item du
Project est passé à « Done » de lui-même.

**La séparation des ports ne protège que des deux piles du projet.** La pile de production n'a
pas pu publier son front sur 8081, le port étant pris par le conteneur d'un autre projet de la
machine. La vérification a été lancée avec `FRONTEND_PORT_PROD=8082`. Rien à corriger dans le
dépôt : c'est la variable qui sert à cela.

Le diff du lot pèse **470 insertions pour 198 suppressions**, sur quatre fichiers de
documentation, `correction.md` compris.

**Preuve de la correction** — rejouée sur `preprod` à `b9da1f3`, puis sur la PR #237.
- Back : `DJANGO_SETTINGS_MODULE=config.settings.test python manage.py test` rend `Ran 96 tests`
  puis `OK`. `check` et `makemigrations --check --dry-run` ne signalent rien.
- Front : `npm run lint` ne rend rien, `npm test` rend `Tests  126 passed (126)` et
  `npm run build` aboutit.
- `check --deploy`, en settings de production : `security.W004` seul, comme sur `main`.
- Les deux piles démarrent, tous services `healthy`, images reconstruites.
- `tests.yml` et `docker-images.yml` sont verts sur la PR. Après la fusion,
  `git log --oneline origin/main..origin/preprod` ne rend rien.

## Lot 15 — Sécurité : dépendances et navigateur

Clos le 2026-10-05 · Epic #274 · Alimente : Bloc 1 — sécurité

**Constat mesuré** — l'audit du 2026-10-05, sur `preprod` à `841ddbe`, ne trouvait aucune faille
dans le code, mais :
- `pip-audit -r backend/requirements.txt` : **25 avis sur 4 paquets** (Django, DRF, PyJWT,
  sqlparse), dont un critique sur PyJWT ;
- `npm audit` : **1 vulnérabilité élevée**, `brace-expansion`, dans l'outillage de lint seul ;
- `tests.yml` : aucune vérification des dépendances, d'où l'accumulation sans alerte ;
- `frontend/nginx.conf` : **aucune Content-Security-Policy**, alors que les deux jetons vivent
  dans `localStorage`.

Filet de départ : **106 tests back**, **135 tests front**.

**Décision et justification** :

- les paquets restent sur leur branche de correctifs (Django 6.0.x, DRF 3.17.x), sans montée de
  version mineure : le lot corrige, il ne migre pas ;
- `npm audit fix` sans `--force` : seul le verrou bouge, `package.json` reste intact ;
- en CI, les deux audits tournent sous `if: !cancelled()`, comme les tests : un audit rouge ne
  cache pas l'état de la suite, et inversement. `npm audit` porte sur tout l'arbre et non sur
  `--omit=dev` : l'outillage de build et de test s'exécute en CI, sa faille compte autant ;
- la CSP est définie une fois (`set $csp`) et reprise par les quatre blocs qui posent des
  en-têtes, plutôt que recopiée quatre fois ;
- `style-src 'self'`, sans `'unsafe-inline'` : Embla et React n'écrivent les styles que par le
  DOM, ce que la CSP ne bloque pas. Le navigateur l'a confirmé sur les 13 routes ;
- le refresh en cookie `httpOnly` et la CSP des pages servies par Django vont dans
  `AMELIORATIONS.md` : le premier touche le back, `apiFetch` et le CSRF, le second une autre
  couche que `nginx.conf`.

**Ce qui a surpris** — trois constats.

**Les avis ont augmenté entre l'audit et le premier ticket.** Le plan en comptait 25. Le même
jour, `pip-audit` en rendait 32. La version corrective prévue pour PyJWT, 2.15.0, en gardait un
sans correctif annoncé : il a fallu monter en 2.15.1. Un compte d'avis ne vaut que le jour où il
est pris, et c'est ce qui justifie l'audit en CI.

**La CSP n'a demandé aucune exception.** Le plan prévoyait d'arbitrer ce qu'exigeraient le
carrousel, les styles de React et les polices. Il n'y avait rien à ouvrir : aucun `style=` dans
le JSX, aucune ressource externe, et Embla ne passe que par `element.style`.

**Vite rend le script en ligne à l'octet près.** Le hash calculé sur `dist/index.html` est celui
de la source : le test peut lire `index.html` sans construire. Le hash couvre aussi le
commentaire du script, si bien qu'une simple retouche de formulation casse le thème sombre en
production. Le test le dit avant.

Le lot pèse **101 insertions pour 14 suppressions** sur 8 fichiers, hors `correction.md`, en
6 commits.

**Preuve de la correction** — rejouée sur `preprod` à `2e9383b`.
- `pip-audit -r backend/requirements.txt` rend `No known vulnerabilities found`, et `npm audit`
  rend `found 0 vulnerabilities`.
- PR d'essai #281, fermée sans merge, avec `PyJWT==2.13.0` : l'étape d'audit du job backend
  échoue sur 13 avis.
- `curl -sI` sur `/`, `/blog`, `/vite.svg`, un fichier de `/assets/` et `/static/` de la pile de
  production : même en-tête CSP. Playwright sur les 13 routes, en clair puis en sombre : aucune
  violation, un script injecté bloqué, `.dark` posé avant le bundle.
- Un espace ajouté au script d'`index.html` fait échouer `npm test`.
- Back : `Ran 106 tests` puis `OK`. Front : `npm run lint` ne rend rien, `npm test` rend
  `Tests  138 passed (138)`, et `npm run build` aboutit.

## Lot 16 — Données personnelles

Clos le 2026-10-05 · Epic #284 · Alimente : Bloc 1 — sécurité

**Constat mesuré** — l'audit du 2026-10-05, points 27 et 28 : `/privacy` promettait plus que le
code ne tenait.
- `Privacy.tsx:82` gardait les messages de contact « le temps d'y répondre », mais rien ne les
  supprimait jamais ;
- la section 6 promettait d'effacer un compte « sans condition », alors que seul l'admin le
  pouvait, à la main, sur demande écrite : `accounts/urls.py` n'exposait aucune suppression ;
- `FormContact.tsx` collectait nom et email sans dire à quoi ils servent, là où l'inscription
  renvoie à `/privacy` (RGPD, art. 13).

Filet de départ : **106 tests back**, **138 tests front**.

**Décision et justification** :

- la mention du formulaire de contact recopie le bloc de `FormSubscribe.tsx` au lieu de
  l'extraire : deux usages, quelques lignes ;
- 16.2 est coupée en deux sous-issues, l'API (#286) puis le front (#287) : chaque moitié a sa
  propre PR et sa propre revue ;
- `DELETE /api/auth/account/` refuse un mauvais mot de passe en `400` et non en `401`, sinon
  `apiFetch` renouvellerait le jeton. Elle a son quota, `account_delete`, à 5 par heure ;
- les messages de contact envoyés depuis l'adresse du compte ne partent pas avec lui : `Contact`
  ne référence aucun utilisateur, et ils suivent la durée de 16.3 ;
- la durée est de 90 jours, en dur et non en variable d'environnement : aucune production ne
  doit garder plus que ce qu'annonce `/privacy`. La comparaison est stricte, donc un message de
  90 jours pile est gardé ;
- la planification de `purger_contacts` reste à 20.4, comme prévu au plan.

**Ce qui a surpris** — trois constats.

**Le plan comptait trois sous-issues, il en a fallu quatre.** 16.2 touchait l'API, `apiFetch`,
une page, le pied de page et `/privacy`. En une seule PR, la revue aurait couvert deux couches à
la fois.

**La promesse a changé de nature avant d'être tenue.** `/privacy` annonce 90 jours, et la
commande sait les appliquer. Mais tant que 20.4 ne la planifie pas, elle ne supprime rien si
personne ne la lance. Avant, aucun code ne supprimait les messages. Maintenant, le code existe
mais rien ne le déclenche.

**La mutation de la limite fait tomber les trois tests, pas un seul.** Avec `<=`, le message de
90 jours pile est supprimé, et tous les tests de la classe le comptent. Le test du cas limite
reste le seul qui dise pourquoi.

Le lot pèse **523 insertions pour 12 suppressions** sur 23 fichiers, hors `correction.md`, en
15 commits.

**Preuve de la correction** — rejouée sur `preprod` à `9ec028f`.
- Sur la pile de développement, un compte actif avec un article : `DELETE /api/auth/account/`
  rend `401` sans jeton, `400` « Le mot de passe est incorrect. » avec un mauvais mot de passe,
  puis `204` avec le bon. Le compte et l'article ont disparu, et le refresh émis avant rend `401`.
- `purger_contacts --dry-run` rend `0 message(s) de plus de 90 jours, rien supprimé.` Pendant
  le ticket, un message de 100 jours a été supprimé et un de 10 jours gardé, et `--dry-run` a
  laissé le total inchangé.
- `FormContact.tsx`, servi par Vite, porte le lien vers `/privacy`. La section 5 de `/privacy`
  annonce 90 jours, la section 6 mène à `/delete-account`.
- Back : `Ran 114 tests` puis `OK`. Front : `npm run lint` ne rend rien, `npm test` rend
  `Tests  146 passed (146)`, et `npm run build` aboutit.

## Lot 17 — Tests du front : combler les trous

Clos le 2026-10-05 · Epic #293 · Alimente : Bloc 1 — qualité

**Constat mesuré** — l'audit du 2026-10-05, point 30 : trois formulaires n'avaient aucun test
de leur envoi.
- `FormArticle` publiait sans test, alors que le lot 18 va l'étendre à l'édition ;
- `FormContact.test.tsx` ne vérifiait que le lien vers `/privacy`, posé au lot 16 ;
- `ForgotPassword` affichait la réponse neutre de l'API sans que rien le vérifie.

Neuf fichiers recopiaient leur propre substitut de `fetch`. Filet de départ : **18 fichiers et
146 tests front**.

**Décision et justification** :

- le substitut est extrait d'abord (#294), pour que les trois nouveaux tests naissent sur
  `frontend/src/test/reseau.ts` au lieu d'en ajouter trois copies ;
- le module est importé par chaque fichier, sans `setupFiles` ni globales : un test qui ne
  l'importe pas garde le vrai `fetch` ;
- `requeteEnvoyee()` ne rend pas les en-têtes, parce que `FormLogin` et `FormSubscribe`
  comparent son objet entier. `dernierAppel()` les donne à qui en a besoin ;
- 17.2 est coupée en un ticket par formulaire (#295, #296, #297) : chacun a ses cas validés
  avant d'écrire, et sa propre mutation ;
- `ForgotPassword` n'a aucune règle de saisie, sa mutation porte donc sur le corps envoyé et sur
  le `detail` affiché.

**Ce qui a surpris** — trois constats.

**Le plan comptait deux sous-issues, il en a fallu quatre.** Trois formulaires dans un seul
ticket, c'était trois listes de cas à valider et trois mutations dans une seule revue.

**« Aucun test » n'était plus vrai pour `FormContact`.** Le lot 16 lui avait donné un fichier
de test, pour le lien vers `/privacy`. Le trou, c'était l'envoi, pas le fichier.

**Le module partagé est vérifié par les tests qu'il sert.** Passer `status < 300` à
`status < 500` dans `reseau.ts` fait tomber 15 tests dans 7 fichiers. Une dérive du contrat
d'`apiFetch` ne passe donc plus inaperçue.

Le lot pèse **474 insertions pour 230 suppressions** sur 15 fichiers, hors `correction.md`, en
16 commits.

**Preuve de la correction** — rejouée sur `preprod` à `a2a65a7`.
- `grep -rn "globalThis.fetch =" frontend/src` ne rend que `src/test/reseau.ts`, et
  `AMELIORATIONS.md` ne contient plus l'entrée « Doublon réseau ».
- Une mutation par formulaire fait tomber au moins un cas, puis est restaurée :
  - `FormArticle`, `author: 1` ajouté au corps ;
  - `FormContact`, `subject` renommé `sujet` ;
  - `ForgotPassword`, un texte fixe à la place de `detail`.
- Aucun fichier de `backend/` ni aucun composant n'a changé.
- Front : `npm run lint` ne rend rien, `npm test` rend `Tests  163 passed (163)` sur 20
  fichiers, et `npm run build` aboutit.

## Lot 18 — Modifier et supprimer un article depuis le front

Clos le 2026-10-06 · Epic #302 · Alimente : Bloc 1 — qualité

**Constat mesuré** — l'audit du 2026-10-05, point 8 : l'API offrait le CRUD complet au
propriétaire (`IsOwnerOrReadOnly`), mais le front ne savait que créer. Pour corriger une
coquille ou retirer son article, l'auteur devait passer par l'admin. Le front ignorait
d'ailleurs qui lisait : le détail ne rendait de l'auteur que son `public_name`. Filet de
départ : **163 tests front et 29 tests `articles`**.

**Décision et justification** :

- le détail rend un booléen `is_author` (#303), calculé sur `request.user`, plutôt que
  l'identifiant de l'auteur à comparer côté front : rien de plus ne sort sur l'auteur, et
  l'endpoint profil d'`AMELIORATIONS.md` reste hors périmètre. La liste et son
  `defer("content")` ne changent pas ;
- la modale de `Blog.tsx` est extraite d'abord dans `ui/Modal` (#304) : modifier et supprimer
  en ajoutaient deux sur la page d'un article, soit trois copies du même assemblage. Échap
  repasse par `onClose`, qui garde l'état de la page aligné sur la fenêtre ;
- `FormArticle` s'étend à l'édition au lieu d'être dupliqué (#305) : prérempli par l'article,
  il envoie un `PATCH` portant `title` et `content` seuls, et n'est monté qu'à l'ouverture
  pour toujours repartir de l'article affiché ;
- la suppression (#306) se confirme dans la `Modal`, jamais par `window.confirm`. Elle mène à
  `/blog` en remplaçant l'entrée d'historique : le retour arrière ne rouvre pas la page d'un
  article effacé. Son état tient en trois `useState`, sans `useForm`, faute de champ à saisir.

**Ce qui a surpris** — trois constats.

**Le plan comptait deux sous-issues, il en a fallu quatre.** La question du plan, « la modale
de `Blog.tsx` se réutilise-t-elle », est devenue un ticket à part. 18.2 a été coupée en
modifier et supprimer, chacun avec sa revue et sa mutation.

**« Annuler » mentait pendant la suppression.** La revue l'a trouvé : une fois le `DELETE`
parti, « Annuler » fermait encore la fenêtre, et la page basculait ensuite sur `/blog`.
« Annuler » et Échap sont désormais verrouillés jusqu'à la réponse. « Fermer » reste actif
exprès : le refuser laisserait l'état ouvert si Chrome force la fermeture au second Échap.

**La CI est tombée sur une dépendance étrangère au lot.** `npm audit` a refusé
`source-map-js` 1.2.1 (GHSA-68fv-2mgg-jv7q), tiré par Vite, Tailwind et jsdom. La montée
en 1.2.2 est passée dans la branche de #306, en commit à part.

Le lot pèse **522 insertions pour 43 suppressions** sur 12 fichiers, hors `correction.md`, en
10 commits.

**Preuve de la correction** — rejouée sur `preprod` à `5cf6b20`.
- Deux mutations font tomber leurs tests, puis sont restaurées :
  - `author_id != request.user.pk` dans `get_is_author` : 3 tests `ArticleEstAuteurTests` ;
  - la condition `is_author` inversée dans `ArticleDetails.tsx` : 7 tests.
- `GET /api/articles/` ne rend `is_author` pour aucun article (test de la liste).
- Back : `manage.py test` passe ses 119 tests, et `makemigrations --check` ne détecte rien.
- Front : `npm run lint` ne rend rien, `npm test` rend `Tests  174 passed (174)` sur 20
  fichiers, `npm run build` aboutit, et `npm audit` ne trouve aucune vulnérabilité.

## Lot 19 — Déploiement : mise en ligne et surveillance

Clos le 2026-10-29 · Epic #312 · Alimente : Bloc 2 — déploiement

**Constat mesuré** — l'audit du 2026-10-05, points 36, 38 et 39 : rien n'était en ligne.
`docker-images.yml` construisait les deux images sans les publier, `compose.prod.yaml` se
lançait à la main, HSTS restait à 0. Le backend n'avait ni `LOGGING` ni destinataire pour ses
erreurs `500`, et rien ne lançait `flushexpiredtokens`. Un conteneur tombé était relancé, mais
personne n'était prévenu. Le lot 20, la surveillance, a été fusionné dans celui-ci le
2026-10-06 : elle se règle sur le même serveur, au même moment.

**Décision et justification** :

- la cible est un VPS, où `compose.prod.yaml` tourne tel que le README le décrivait, plutôt
  qu'une plateforme qui aurait tout fait réécrire. Son nginx vit dans un conteneur, sur le
  réseau `web` : `compose.vps.yaml` retire les ports publiés et branche le front et l'API sur
  ce réseau (#324) ;
- les images partent sur GHCR au seul push sur `main`, étiquetées par SHA et `latest` (#314),
  et la production les tire sans construire (#323). Un job `déploiement` lance ensuite
  `scripts/deployer-vps.sh <sha>` en SSH et échoue si la pile n'est pas `healthy` en 60 s
  (#326) ;
- journaux horodatés au niveau réglable (#318), puis rapport des `500` par `mail_admins`
  plutôt que Sentry : le relais SMTP existait, et le rapport sort filtré, sans mot de passe,
  jeton, email ni IP (#319). Le relais réel est Brevo (#325) ;
- la sonde est l'Uptime Kuma déjà installé sur le VPS, avec une alerte Telegram (#327) : pas
  de seconde machine, et une panne du VPS entier n'est donc pas vue ;
- la purge de nuit est un service `purge` de `compose.prod.yaml`, sur l'image du backend
  (#328) : il part avec chaque déploiement, sans rien installer sur le serveur.

**Ce qui a surpris** — quatre constats.

**Le plan comptait huit tâches, il a fallu dix sous-issues.** 19.2 a été coupée entre la
publication et le tirage des images, 19.4 entre la mise en ligne et le relais SMTP.

**Le VPS bloquait l'email sortant.** Après la mise en ligne, aucun email ne partait :
l'hébergeur ferme 25, 465 et 587. Le relais Brevo passe par 2525, toujours en STARTTLS, et
l'expéditeur doit rester sur `kickster.fr` : Brevo rejette un autre domaine dans ses propres
journaux, sans erreur côté Django.

**Le déploiement a été simplifié le jour même.** La première version passait par un compte
`deploy`, une règle sudo et une clé limitée à une commande forcée. Trop d'étapes pour le
besoin : la PR #346 l'a ramenée à une clé du compte `apps`, avec le même script.

**L'epic portait un critère sans tâche.** « La base de production est sauvegardée chaque nuit »
figurait dans ses critères, mais dans aucune tâche du plan ni aucune sous-issue. Le lot est
clos sans elle, et la sauvegarde va à `AMELIORATIONS.md`, avec les paliers HSTS suivants.

Le lot pèse **674 insertions pour 109 suppressions** sur 14 fichiers, hors `correction.md` et
`journal.md`, en 44 commits.

**Preuve de la correction** — rejouée sur `preprod` à `a3814c6`, et sur le site en ligne.
- `https://weeb.kickster.fr/` répond `200` avec `strict-transport-security: max-age=3600`,
  `http://` répond `301` vers `https://`, et `/api/articles/` répond `200`.
- `compose.prod.yaml` publie 2 ports, et 0 une fois `compose.vps.yaml` ajouté. Ses services
  sont `db backend frontend purge`.
- Le dernier push sur `main`, le 2026-10-06, a publié les deux images et déployé (jobs
  `backend`, `frontend` et `déploiement` en succès). `preprod` a 15 commits d'avance, la
  sonde et la purge comprises : elles partiront en production au prochain merge vers `main`.
- Back : `manage.py test` passe ses 126 tests.
- Front : `npm run lint` ne rend rien, et `npm test` rend `Tests  174 passed (174)` sur 20
  fichiers. `npm audit` et `pip-audit` échouent sur des failles publiées depuis, suivies par
  #352 et #353.

## Lot 22 — Image de couverture des articles

Clos le 2026-10-31 · Epic #330 · Alimente : Bloc 1 + 2 — qualité et déploiement

**Constat mesuré** — `Article` n'avait que titre, texte, auteur et dates : aucun champ image, et
`AMELIORATIONS.md` rangeait les couvertures parmi les fonctionnalités écartées depuis #175. Le
lot n'est pas issu de l'audit : c'est une fonctionnalité, découpée par `/plan-chapitre`. Au
départ, la suite backend comptait 126 tests et Vitest 174.

**Décision et justification** :

- un `ImageField` sur le disque du serveur, dans le volume `media_data`, servi par le nginx du
  conteneur du front comme `/static/` : aucun stockage externe. nginx ne sert sous `/media/` que
  quatre extensions d'image, le reste répond `404` (#332) : les fichiers viennent d'inconnus et
  partent sur l'origine du site ;
- chaque contrôle porte sur le contenu, pas sur le nom : Pillow lit le fichier, 5 Mo et
  40 mégapixels au plus, JPEG, PNG ou WebP, nom tiré au hasard. Les écritures d'article sont
  bornées à 20 par heure et par compte (#335) ;
- toute image reçue est redressée, ramenée à 1600 px sur son plus grand côté et réenregistrée
  en WebP sans EXIF ni XMP (#336). Le profil de couleur est gardé : il ne dit rien de l'auteur,
  et une photo Display P3 ternirait sans lui ;
- l'effacement passe par des signaux, pas par `Article.delete()` : la suppression d'un compte
  emporte ses articles en cascade sans jamais appeler leur `delete()`. Il attend la validation
  de la transaction : annulée, elle garde l'article et son image (#335, #337) ;
- le formulaire n'envoie du multipart que si l'image est jointe ou retirée, du JSON sinon
  (#338).

**Ce qui a surpris** — cinq constats.

**Le critère des 1600 px était faux pour un portrait.** L'epic disait « de large ». Une photo
4000 × 3000 tournée par son EXIF fait 3000 × 4000 : bornée en largeur, elle restait trop
haute. La limite porte sur le plus grand côté. La conversion en WebP n'était pas prévue non plus.

**Le contrôle de Django ne décode pas l'image.** Un JPEG tronqué, ou un PNG au bloc de texte
piégé, passait son `verify()` et faisait répondre `500` au réencodage. Ils sont refusés en `400`.
Un JPEG à plusieurs images (MPO, celui de certains téléphones) est refusé comme « format » :
consigné dans `AMELIORATIONS.md`.

**L'effacement est arrivé un ticket trop tôt.** Il fallait l'écrire avec l'envoi (#335), sans
quoi chaque remplacement laissait un orphelin. #337 n'a ajouté que ses preuves, par l'API.

**Le nginx du VPS est hors du dépôt.** Il refuse par défaut tout corps de plus de 1 Mo, quand
l'API en admet 5 : sans `client_max_body_size 6m;`, une grande photo prendrait un `413` en
production. Suivi par #360, qui attend la publication sur `main`.

**La CI du front est tombée en route.** Une alerte d'audit sur `minimatch` et des tests trop
lents sous charge l'ont rendue rouge sans lien avec le lot. Réparée à part (#365, PR #366).

Le lot pèse **1 429 insertions pour 554 suppressions** sur ses 9 PR, en 32 commits ; 434 de ces
suppressions viennent de #361, qui a aussi compacté le README de 35 à 24 Ko.

**Preuve de la correction** — rejouée sur `preprod` à `c7ec2d2`.
- `GET /api/articles/` sur la pile de développement : 32 articles, les 12 de la première page
  ont un `cover`, en URL absolue sous `/media/articles/`.
- Back : `manage.py test` passe ses 158 tests, et `makemigrations --check` ne propose rien.
- Front : `npm run lint` ne rend rien, `npm test` rend `Tests  190 passed (190)`, et
  `npm run build` aboutit.
- CI : `Tests` et `Images Docker` en succès sur `c7ec2d2`. Rien n'est encore en production :
  le lot partira au prochain merge vers `main`, avec #360.

## Lot 23 — Audit du dépôt complet

Clos le 2026-12-01 · Epic #377 · Alimente : Bloc 1 + 2 — qualité, sécurité et déploiement

**Constat mesuré** — l'audit du 2026-11-30 (`docs/audits/2026-11-30-depot-complet.md`) relit
186 fichiers, 14 379 lignes, au commit `8059d6a` : **1 critique, 11 majeurs, 86 mineurs**.
Le critique : une règle de saisie recopiée dans plusieurs formulaires, et aucun minimum côté
serveur, si bien qu'un script publiait un article d'un caractère. Au départ, la suite backend
comptait 158 tests, Vitest 190 ; `accounts/tests.py` faisait 917 lignes, `articles/tests.py`
1 025.

**Décision et justification** :

- un ticket par zone, 28 en tout, dont 22 enchaînés en boucle (#382 à #403) ; deux revues
  d'ensemble ajoutées en route, sur chaque moitié de la boucle (#428, #447) ;
- la révocation des sessions descend de la vue au modèle (`CustomUser.save()`) : un mot de passe
  changé par l'admin ou par `changepassword` ne coupait aucune session (#429) ;
- l'inscription d'une adresse déjà prise rend le même `201` qu'une adresse libre, et prévient le
  titulaire par email (#384) : l'énumération des comptes disparaît, le temps de réponse reste,
  écrit au rapport technique ;
- `MAX_ENTRIES` du cache des quotas reste à 1 000 malgré une alerte de sécurité moyenne : une
  valeur plus haute ne protège de rien, un bloc IPv6 /64 fournit des milliers d'adresses ; le
  rempart est le quota par adresse (#411) ;
- l'API navigable de DRF est coupée en production plutôt que d'assouplir la CSP pour ses styles
  en ligne (#408) ;
- écartés avec leur raison au rapport technique : l'index sur l'ordre des articles (sans enjeu à
  ce volume) et le cache de couches du job e2e. La sauvegarde des images et la clé de déploiement
  restreinte vont au serveur, avec #374 ;
- `AMELIORATIONS.md` est retiré : chaque piste est devenue une issue ou une limite du rapport
  technique (#405).

**Ce qui a surpris** — quatre constats.

**Ranger les tests a fait perdre des tests, et c'était voulu.** Couper les deux gros fichiers par
sujet (#407) a montré neuf tests recouverts par d'autres et deux paires à fusionner : la suite
est passée de 158 à 147 tests, le plus long module à 340 lignes.

**Les revues par ticket ne voient pas tout.** Les deux revues d'ensemble ont trouvé 2 majeurs et
32 mineurs que chaque revue de ticket avait laissés passer, dont la session gardée après un
changement de mot de passe par l'admin (#428 → #429, #447 → #448). Un commentaire posé dans la
boucle (« il faut 1 000 adresses ») s'y est révélé faux : une entrée vaut un couple scope-client.

**Les rouges annoncés ne tombent pas toujours juste.** Plusieurs mesures ont rendu un compte
différent de l'annoncé, presque toujours parce qu'un autre test lisait le même texte (#414 :
3 rouges au lieu de 1 ; #438 : 3 au lieu de 2). Une mutation est restée verte (#450) : le bloc
`/static/` de nginx héritait déjà des en-têtes, il n'y avait rien à garder. Un test du retour
après connexion était vert avant comme après (#437) ; la faille `/\` qu'il ne voyait pas a été
fermée à part (#448), avec des tabulations et sauts de ligne qui passaient aussi.

**Une migration peut bloquer la production.** Ranger les emails en minuscules (#414) échoue si
deux comptes ne diffèrent que par la casse : à contrôler sur le VPS avant le merge vers `main`.

Le lot pèse **6 109 insertions pour 4 236 suppressions** sur 29 PR, en 148 commits ; #407, simple
déplacement de tests, en porte 1 955 et 1 960.

**Preuve de la correction** — rejouée sur la branche de #405, partie de `preprod` à `dd61bbf`.
- Vérification complète : documentation, `eslint`, Vitest, build, `manage.py check`, migrations
  à jour et tests Django passent ; « Tout passe ».
- Back : `manage.py test` passe ses **188 tests** (158 avant le lot, 147 après le rangement).
- Front : `npm test` rend `Tests  238 passed (238)` (190 avant le lot).
- Restent ouverts, au serveur : #374 (sauvegarde, durcissement du VPS) et #360. Rien n'est encore
  en production : le lot partira au prochain merge vers `main`.
