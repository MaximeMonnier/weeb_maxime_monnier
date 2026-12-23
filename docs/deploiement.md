# Déployer Weeb

- [La configuration de production](#la-configuration-de-production)
- [Derrière le nginx du serveur](#derrière-le-nginx-du-serveur)
- [Sur le VPS](#sur-le-vps)
- [Surveillance](#surveillance)
- [Déploiement automatique](#déploiement-automatique)
- [Mesures prévues](#mesures-prévues)

Front et API ne sont publiés que sur `127.0.0.1` ; TLS et ouverture au réseau reviennent au nginx
**du serveur**, hors Compose. Jamais sur `0.0.0.0` : n'importe qui pourrait forger
`X-Forwarded-Proto`.

## La configuration de production

`cp .env.prod.example .env.prod`. Chargé après `.env`, il gagne variable par variable :

| Variable | Valeur | Pourquoi |
|---|---|---|
| `POSTGRES_SSLMODE` | `disable` | la base ne quitte pas le réseau `interne` |
| `DJANGO_BEHIND_PROXY` | `1` | **Exigée** : le backend refuse de démarrer sans. Django croit le `X-Forwarded-Proto` que nginx écrase, et compte les quotas sur la dernière adresse de `X-Forwarded-For` |
| `CORS_ALLOWED_ORIGINS` | **vide** | même origine. La ligne doit rester : omise, les origines du développement passent |
| `DJANGO_HSTS_SECONDS` | `0` | tant que la pile est jointe sur `localhost` |
| `DJANGO_LOG_LEVEL` | `INFO` | la ligne doit rester, sinon un `DEBUG` du `.env` passe |
| `EMAIL_HOST` | le relais SMTP | **exigée** : le backend refuse de démarrer sans |
| `FRONTEND_URL` | l'adresse publique du front | **exigée** : racine des liens envoyés par email |
| `DJANGO_ADMINS` | les adresses qui suivent le site | **exigée** : reçoivent chaque erreur 500 |
| `DEFAULT_FROM_EMAIL` | une adresse du domaine authentifié auprès du relais | **exigée** : le backend refuse de démarrer sans ; un autre domaine est rejeté en silence |
| `DJANGO_ALLOWED_HOSTS` | le domaine et `127.0.0.1` | **exigée** : sans `127.0.0.1`, qu'interroge la sonde de santé, le backend refuse de démarrer ; héritée sans le domaine, chaque requête sur le domaine reçoit un `400` |
| `DJANGO_SECRET_KEY` | une clé propre à la production | **exigée** : jamais celle du développement |

Les autres lignes de `.env.prod.example` restent décommentées : supprimée, une ligne hérite de la
valeur du `.env`, ou à défaut du défaut du code. `VITE_API_URL`, `IMAGE_TAG` et les ports restent
dans le `.env`.

Un oui/non (`EMAIL_USE_TLS`) s'écrit `1`, `true`, `yes`, `on`, `0`, `false`, `no` ou `off`, un quota
(`THROTTLE_*`) `5/min` ou `20/hour`. Toute valeur illisible, nombre compris, empêche le démarrage.

Le serveur ne construit rien : il tire de GHCR l'étiquette `IMAGE_TAG` (un SHA de `main`, ou vide
pour `latest`). Revenir à un SHA ancien ne défait pas les migrations appliquées.

```bash
docker compose -f compose.prod.yaml pull
docker compose -f compose.prod.yaml up -d --no-build --wait --wait-timeout 60
docker compose -f compose.prod.yaml exec backend python manage.py createsuperuser
docker compose -f compose.prod.yaml exec backend python manage.py sendtestemail --admins
curl -s -o /dev/null -w '%{http_code}\n' -H 'X-Forwarded-Proto: https' http://127.0.0.1:8001/api/articles/   # 200
```

- `--no-build` : sans lui, une étiquette absente de GHCR se construit en local sans prévenir.
- `--wait-timeout` : sans lui, `--wait` attend indéfiniment un service qui reboucle.
- `purge` lance `purger_contacts`, `flushexpiredtokens` et `purger_quotas` au démarrage puis chaque jour.

## Derrière le nginx du serveur

Obligatoire : sans lui, l'API répond `301` à toute requête en clair. À adapter au domaine :

```nginx
# /etc/nginx/sites-available/weeb

# Ni paramètres ni Referer dans le journal : le lien de réinitialisation porte son jeton dans l'adresse.
map $request_uri $chemin_demande {
    "~^(?<avant_parametres>[^?]*)" $avant_parametres;
}
log_format sans_parametres '$remote_addr [$time_local] "$request_method $chemin_demande" $status $body_bytes_sent "$http_user_agent"';

# Essais de connexion à l'admin, que les quotas de DRF ne voient pas : seul l'envoi du formulaire compte.
map $request_method $essai_admin {
    default "";
    POST    $binary_remote_addr;
}
limit_req_zone $essai_admin zone=connexion_admin:1m rate=5r/m;

# Host inconnu : connexion fermée, sinon la redirection réfléchirait un Host forgé.
server {
    listen 80  default_server;
    listen [::]:80 default_server;
    listen 443 ssl default_server;
    listen [::]:443 ssl default_server;
    server_tokens off;

    ssl_certificate     /etc/letsencrypt/live/weeb.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/weeb.example.com/privkey.pem;
    # Négociée avant le SNI : seul le default_server la fixe.
    ssl_protocols       TLSv1.2 TLSv1.3;
    # Négociée après le SNI : répétée dans le serveur nommé.
    ssl_ciphers         ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 1d;
    ssl_session_tickets off;

    return 444;
}

server {
    listen 80;
    listen [::]:80;
    server_name weeb.example.com;
    server_tokens off;
    access_log /var/log/nginx/access.log sans_parametres;

    location /.well-known/acme-challenge/ {
        root /var/www/html;
    }
    # Dans une location : au niveau du server, le return passerait avant le défi de certbot.
    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;   # nginx < 1.25.1 : `listen 443 ssl http2;` à la place
    server_name weeb.example.com;
    server_tokens off;
    access_log /var/log/nginx/access.log sans_parametres;

    ssl_certificate     /etc/letsencrypt/live/weeb.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/weeb.example.com/privkey.pem;
    ssl_ciphers         ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;

    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    # Sans lui, les quotas comptent tous les visiteurs sous l'IP de nginx.
    proxy_set_header X-Forwarded-For   $remote_addr;
    # $scheme écrase la valeur du client ; $http_x_forwarded_proto la relaierait.
    proxy_set_header X-Forwarded-Proto $scheme;

    # Sans barre finale : avec, /api/ serait retiré et Django rendrait 404.
    location /api/ {
        client_max_body_size 6m;   # défaut 1 Mo : trop peu pour une couverture
        proxy_pass http://127.0.0.1:8001;
    }
    # Cinq essais d'affilée, puis un toutes les douze secondes ; au-delà, 429.
    location = /admin/login/ {
        limit_req zone=connexion_admin burst=4 nodelay;
        limit_req_status 429;
        proxy_pass http://127.0.0.1:8001;
    }
    location /admin/ {
        client_max_body_size 6m;   # une couverture envoyée par l'admin, comme par l'API
        proxy_pass http://127.0.0.1:8001;
    }
    # Le plan des articles, produit par Django, doit être à la racine pour lister /articles/.
    location = /sitemap-articles.xml {
        proxy_pass http://127.0.0.1:8001;
    }
    # Le site, /static/ et /media/, servis par le conteneur du front.
    location / {
        # Avec un vrai domaine, même max-age que DJANGO_HSTS_SECONDS :
        # add_header Strict-Transport-Security "max-age=3600; includeSubDomains" always;
        proxy_pass http://127.0.0.1:8081;
    }
}
```

`8001` et `8081` sont `BACKEND_PORT_PROD` et `FRONTEND_PORT_PROD`. Activer, la pile démarrée
(sinon `502`) :

```bash
sudo rm -f /etc/nginx/sites-enabled/default    # son default_server ferait échouer nginx -t
sudo ln -s /etc/nginx/sites-available/weeb /etc/nginx/sites-enabled/weeb
sudo nginx -t && sudo systemctl reload nginx
```

## Sur le VPS

Le site tourne sur `https://weeb.kickster.fr`. Le nginx du VPS est un conteneur du réseau externe
`web`, qui n'atteint pas le `127.0.0.1` de l'hôte : `compose.vps.yaml`, chargé après
`compose.prod.yaml`, retire les `ports:` et branche front et API sur `web` (alias
`weeb-frontend`, `weeb-backend`).

Le clone vit dans `/home/apps/docker/apps/weeb`, sous `apps`. Son `.env` pose
`COMPOSE_FILE=compose.prod.yaml:compose.vps.yaml` : les commandes s'y tapent **sans** `-f`. Un
`-f compose.prod.yaml` seul sortirait les conteneurs de `web` (`502`). Vérifier par
`docker compose ps` puis `curl -sI https://weeb.kickster.fr/api/articles/`.

Côté nginx (`/home/apps/nginx`, hors dépôt), recharger par
`docker exec nginx nginx -t && docker exec nginx nginx -s reload` :

| Fichier | Rôle |
|---|---|
| `conf.d/weeb.conf` | `X-Forwarded-Proto` et `X-Forwarded-For` comme ci-dessus ; `/api/` et `/admin/`, chacun avec `client_max_body_size 6m;`, la limite d'essais de `/admin/login/`, et `/sitemap-articles.xml`, vers `weeb-backend:8000`, le reste vers `weeb-frontend:8080` ; seul HSTS du site (`max-age` = `DJANGO_HSTS_SECONDS`) |
| `snippets/ssl-app.conf` | `ssl.conf` sans ses `add_header` : front et Django posent les leurs |

Tout autre conteneur de `web` joint l'API directement : il pourrait y forger `X-Forwarded-Proto`, et `X-Forwarded-For` pour changer d'adresse à chaque requête et échapper aux quotas. Un réseau réservé au nginx et à weeb, à la place de `web`, fermerait ce chemin.

Emails par le relais Brevo, authentifié sur `kickster.fr` (DKIM et DMARC dans Cloudflare, en
« DNS only »). Le VPS bloque 587 et 465 : `EMAIL_PORT=2525`. `DEFAULT_FROM_EMAIL` reste sur
`kickster.fr`, sinon Brevo rejette en silence.

## Surveillance

L'Uptime Kuma du VPS (`status.kickster.fr`) interroge chaque minute `https://weeb.kickster.fr/`
et `/api/articles/` (mot-clé `count`) et prévient par Telegram. Sur le même serveur, il ne voit
pas une panne du VPS entier.

## Déploiement automatique

Après la réussite des tests et la publication des images d'un push sur `main`, le job
`déploiement` de `docker-images.yml`
lance en SSH, sous `apps`, `scripts/deployer-vps.sh <sha>` : avance rapide du clone,
`IMAGE_TAG=<sha>` dans le `.env`, `pull`, `up -d --no-build --wait --wait-timeout 60`. En cas
d'échec : état et journaux du backend et du front, puis retour au commit, à l'étiquette et aux
conteneurs d'avant. Après un succès : purge des images du dépôt de plus de sept jours. Deux
déploiements ne se chevauchent pas : la CI les met en file, et le script refuse de démarrer pendant un autre (verrou sur `.git`, code 3).

| Secret du dépôt | Valeur |
|---|---|
| `VPS_HOST` | l'adresse du VPS, hors proxy Cloudflare (il ne relaie pas SSH) |
| `VPS_USER` | `apps` |
| `VPS_SSH_KEY` | une clé privée dédiée, sans phrase de passe |
| `VPS_KNOWN_HOSTS` | l'empreinte du VPS, sous le nom de `VPS_HOST` (`[adresse]:port` avec `VPS_PORT`) |
| `VPS_PORT` | facultatif, `22` par défaut |

```bash
ssh-keygen -t ed25519 -N '' -C weeb-deploy -f ~/.ssh/weeb-deploy
gh secret set VPS_SSH_KEY < ~/.ssh/weeb-deploy
ssh-keyscan -t ed25519 '<adresse>' > /tmp/vps_known_hosts && ssh-keygen -lf /tmp/vps_known_hosts
gh secret set VPS_KNOWN_HOSTS < /tmp/vps_known_hosts
```

Pièges :
- clé publique dans `/home/apps/.ssh/authorized_keys`, puis `sudo restorecon -R /home/apps/.ssh`,
  sans quoi SELinux la refuse en silence ;
- comparer l'empreinte à `sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` ;
- un `AllowUsers` de sshd doit nommer `apps` ;
- le script arrive par `git pull`, jamais par copie ; un commit fait à la main sur le VPS bloque
  l'avance rapide, donc tout déploiement ;
- une migration n'est jamais défaite par le retour arrière : chaque migration doit rester
  compatible avec l'image précédente (ajouter avant de retirer, en deux déploiements) ;
- relancer le job d'un ancien commit remet ses images, pas ses fichiers Compose.

## Mesures prévues

Pas encore en place ; le choix est fait, la mise en œuvre viendra plus tard.

- **Sauvegarde chaque nuit, en plus de celle de l'hébergeur.** Non retenue à l'échelle de ce
  projet, gardée comme piste. L'hébergeur copie le serveur
  entier, sans garantir un état cohérent de la base. Un service `sauvegarde` dans
  `compose.prod.yaml`, en boucle comme `purge` (un service qui sortirait ferait échouer
  `deployer-vps.sh`), écrira chaque nuit un `pg_dump` et une archive du volume `media_data`,
  monté en lecture seule, dans un dossier du clone, sept jours gardés. Le réseau `interne` étant
  fermé, la copie hors du VPS se **tire** depuis un poste (`rsync` par SSH) : aucun secret de
  stockage sur le serveur. SELinux est actif : le montage du dossier demande `:z`. Restauration :
  `pg_restore --clean --if-exists --no-owner` dans le conteneur `db`, puis l'archive détarée
  dans `weeb-prod_media_data`. Le procédé a été essayé sur des données factices : lignes et
  image reviennent identiques.
- **Façade du nginx du VPS** (`/home/apps/nginx/conf.d/weeb.conf`, hors dépôt) :
  `limit_req_zone` sur `/api/auth/login/` et `/api/auth/password-reset/`, qui garde l'abus hors
  de Python ; `allow` de l'adresse de l'administrateur puis `deny all` sur `/admin/`, en plus de
  la limite d'essais déjà en place.
- **HSTS monté à un jour** (`86400`), au nginx et dans `DJANGO_HSTS_SECONDS` ensemble. Le palier
  d'un an, qui éteindrait W021, attend : il ne se révoque pas.
- **Clé de déploiement restreinte.** Sa ligne dans `/home/apps/.ssh/authorized_keys` sera préfixée
  de `restrict,command="/home/apps/docker/apps/weeb/scripts/deployer-vps.sh ${SSH_ORIGINAL_COMMAND##* }"` :
  seul le SHA, dernier mot envoyé par la CI, passe au script, qui le valide. Volée, la clé
  n'ouvrira plus de shell.
